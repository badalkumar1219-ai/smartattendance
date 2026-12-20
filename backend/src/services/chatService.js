import { env } from '../config/env.js'
import { store, ROLES, generateId, appendAuditLog } from '../models/store.js'
import { logger } from '../utils/logger.js'
import {
  checkRoleAccessForPrompt,
  buildRoleScopedContext,
} from './chatContextService.js'

const MAX_HISTORY_PER_USER = 40

function getUserChatList(userId) {
  if (!store.chatHistory.has(userId)) {
    store.chatHistory.set(userId, [])
  }
  return store.chatHistory.get(userId)
}

export function getChatHistory(userId) {
  return [...getUserChatList(userId)]
}

export function clearChatHistory(userId) {
  store.chatHistory.set(userId, [])
}

function buildSystemPrompt(user, context) {
  return [
    `You are SmartAttend AI Assistant for the Smart AI Attendance System.`,
    `Authenticated User: ${user.name} (Role: ${user.role}).`,
    `STRICT GROUNDING & PRIVACY RULES:`,
    `1. Answer ONLY using the live JSON data in LIVE_SYSTEM_DATA below and general SmartAttend usage instructions.`,
    `2. NEVER invent, estimate, or fabricate attendance percentages, dates, student names, or counts. If data is missing or empty, state clearly that no record exists in the live database.`,
    `3. Enforce role restrictions: Student can only access their own records; Teacher can only access their assigned classes and enrolled students; Admin can access institution-wide summaries, alerts, and reports. Refuse any request outside the user's role.`,
    `4. Keep responses concise, structured, and easy to read with bullet points where helpful.`,
    ``,
    `LIVE_SYSTEM_DATA:`,
    JSON.stringify(context),
  ].join('\n')
}

function resolveAiProvider(aiConfig) {
  if (aiConfig.provider && aiConfig.provider !== 'auto') {
    return aiConfig.provider
  }
  if (aiConfig.apiKey.startsWith('AIza') || aiConfig.model.toLowerCase().includes('gemini')) {
    return 'gemini'
  }
  return 'openai'
}

async function callGeminiApi({ apiKey, model, baseUrl, systemPrompt, history, prompt, timeoutMs }) {
  const resolvedModel = model || 'gemini-2.0-flash'
  const root =
    baseUrl || 'https://generativelanguage.googleapis.com/v1beta'
  const url = `${root}/models/${encodeURIComponent(resolvedModel)}:generateContent?key=${encodeURIComponent(apiKey)}`

  const contents = [
    ...history.slice(-10).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })),
    { role: 'user', parts: [{ text: prompt }] },
  ]

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      throw new Error(`Gemini API responded with status ${res.status}`)
    }

    const data = await res.json()
    const reply = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text)
      .filter(Boolean)
      .join('\n')
      .trim()

    if (!reply) {
      throw new Error('Empty response received from Gemini API')
    }

    return { reply, provider: `gemini:${resolvedModel}` }
  } finally {
    clearTimeout(timer)
  }
}

async function callOpenAiCompatibleApi({
  apiKey,
  model,
  baseUrl,
  systemPrompt,
  history,
  prompt,
  timeoutMs,
}) {
  const resolvedModel = model || 'gpt-4o-mini'
  const url = `${baseUrl || 'https://api.openai.com/v1'}/chat/completions`

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-10).map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    { role: 'user', content: prompt },
  ]

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: resolvedModel,
        messages,
        temperature: 0.2,
        max_tokens: 700,
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      throw new Error(`OpenAI-compatible API responded with status ${res.status}`)
    }

    const data = await res.json()
    const reply = data?.choices?.[0]?.message?.content?.trim()

    if (!reply) {
      throw new Error('Empty response received from AI API')
    }

    return { reply, provider: `openai:${resolvedModel}` }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Deterministic live-data responder used when no external AI_API_KEY is configured
 * or if the external AI API is unavailable. Never generates fake attendance data.
 */
function buildGroundedLocalReply(user, prompt, context) {
  const q = prompt.toLowerCase()

  if (
    q.includes('how') &&
    (q.includes('mark') || q.includes('camera') || q.includes('face') || q.includes('register'))
  ) {
    if (user.role === ROLES.STUDENT) {
      return [
        `Here is how SmartAttend works for your Student account:`,
        `- **Camera & Attendance**: Open **Dashboard** to test your webcam via MediaDevices, or go to **Attendance** to mark attendance.`,
        `- **Profile Photo / Face Registration**: Your face registration status is currently **${context.viewer.faceRegistered ? 'Registered' : 'Not registered'}**.`,
        `- **Minimum Requirement**: Maintain at least **${context.rules.minAttendancePercent}%** attendance across enrolled classes.`,
      ].join('\n')
    }
    if (user.role === ROLES.TEACHER) {
      return [
        `As a Teacher, you can manage class attendance in **Take Attendance**:`,
        `- Select one of your assigned classes (${context.myClasses.map((c) => c.code).join(', ') || 'none assigned'}).`,
        `- Use **AI Scan All** or toggle individual student statuses (${context.rules.allowManualOverride ? 'manual override is enabled' : 'manual override is disabled by Admin'}).`,
      ].join('\n')
    }
  }

  if (user.role === ROLES.STUDENT) {
    const s = context.myAttendanceStats
    const subjects = context.mySubjectBreakdown
    const recent = context.myRecentRecords

    if (q.includes('subject') || q.includes('course') || q.includes('class')) {
      if (subjects.length === 0) {
        return `No enrolled subjects or attendance records were found for ${context.viewer.name} (${context.viewer.rollNo}).`
      }
      const lines = subjects.map(
        (sub) =>
          `- **${sub.subject} (${sub.courseCode})**: ${sub.percent}% (${sub.present} present, ${sub.late} late, ${sub.absent} absent out of ${sub.total} recorded)`
      )
      return [
        `Live subject-wise attendance for **${context.viewer.name} (${context.viewer.rollNo})**:`,
        ...lines,
      ].join('\n')
    }

    if (q.includes('recent') || q.includes('history') || q.includes('last') || q.includes('date')) {
      if (recent.length === 0) {
        return `There are no recorded attendance entries yet for ${context.viewer.name}.`
      }
      const lines = recent.slice(0, 6).map(
        (r) =>
          `- **${r.date}** · ${r.subject} (${r.courseCode}): **${r.status.toUpperCase()}** at ${r.time} (${r.method})`
      )
      return [`Your most recent live attendance records:`, ...lines].join('\n')
    }

    if (q.includes('risk') || q.includes('warning') || q.includes('eligible') || q.includes('below')) {
      const belowThreshold = subjects.filter(
        (sub) => sub.total > 0 && sub.percent < context.rules.minAttendancePercent
      )
      return [
        `Your overall live attendance is **${s.percentage}%** (minimum required: **${context.rules.minAttendancePercent}%**).`,
        s.atRisk
          ? `Status: **At Risk** — your overall attendance is below ${context.rules.minAttendancePercent}%.`
          : `Status: **Good Standing** — your overall attendance meets the ${context.rules.minAttendancePercent}% threshold.`,
        belowThreshold.length > 0
          ? `Subjects below threshold: ${belowThreshold.map((b) => `${b.subject} (${b.percent}%)`).join(', ')}.`
          : `All recorded subjects are currently at or above ${context.rules.minAttendancePercent}%.`,
      ].join('\n')
    }

    return [
      `Live attendance summary for **${context.viewer.name} (${context.viewer.rollNo})**:`,
      `- **Overall Rate**: **${s.percentage}%** (${s.present} present, ${s.late} late, ${s.absent} absent across **${s.totalClasses}** recorded sessions)`,
      `- **Standing**: ${s.atRisk ? `At Risk (below ${context.rules.minAttendancePercent}%)` : `Active / Good Standing (≥ ${context.rules.minAttendancePercent}%)`}`,
      `- **Enrolled Classes**: ${context.myEnrolledClasses.map((c) => `${c.code} (${c.name})`).join(', ') || 'None'}`,
    ].join('\n')
  }

  if (user.role === ROLES.TEACHER) {
    const classes = context.myClasses
    const atRisk = context.atRiskStudentsInMyClasses

    if (q.includes('risk') || q.includes('absent') || q.includes('low') || q.includes('student')) {
      const absentToday = context.recentClassRecords.filter((r) => r.status === 'absent')
      return [
        `Live student status across your assigned classes (${classes.map((c) => c.code).join(', ')}):`,
        `- **Students below ${context.rules.minAttendancePercent}%**: ${
          atRisk.length > 0
            ? atRisk.map((s) => `${s.name} (${s.rollNo}) — ${s.stats.percentage}%`).join('; ')
            : 'None currently at risk'
        }`,
        `- **Recorded Absent Entries**: ${
          absentToday.length > 0
            ? absentToday
                .slice(0, 6)
                .map((r) => `${r.studentName} (${r.rollNo}) in ${r.courseCode} on ${r.date}`)
                .join('; ')
            : 'No absent records found'
        }`,
      ].join('\n')
    }

    if (classes.length === 0) {
      return `You currently have no classes assigned in the live system.`
    }

    const lines = classes.map(
      (c) =>
        `- **${c.code} — ${c.name} (Sec ${c.section})**: ${c.enrolledCount} enrolled, ${c.recordedSessions} recorded entries (${c.present} present, ${c.late} late, ${c.absent} absent${c.attendanceRatePercent !== null ? `, rate ${c.attendanceRatePercent}%` : ''})`
    )
    return [
      `Live class & report summary for **${context.viewer.name}**:`,
      ...lines,
      `At-risk students in your classes: **${atRisk.length}**.`,
    ].join('\n')
  }

  // Admin grounded response
  const sum = context.institutionSummary
  if (q.includes('alert') || q.includes('risk') || q.includes('warning')) {
    const atRiskList = context.students.filter((s) => s.stats.atRisk)
    return [
      `Live Risk & Alert Overview:`,
      `- **At-Risk Students (${atRiskList.length})**: ${
        atRiskList.length > 0
          ? atRiskList.map((s) => `${s.name} (${s.rollNo}) — ${s.stats.percentage}%`).join('; ')
          : 'None'
      }`,
      `- **Active Alerts (${context.activeAlerts.length})**: ${
        context.activeAlerts.length > 0
          ? context.activeAlerts.map((a) => `[${a.type.toUpperCase()}] ${a.message}`).join('; ')
          : 'No unresolved alerts'
      }`,
    ].join('\n')
  }

  if (q.includes('department') || q.includes('report') || q.includes('summary')) {
    const deptLines = context.departments.map(
      (d) =>
        `- **${d.name} (${d.code})**: ${d.students} student(s), ${d.teachers} teacher(s)${d.avgAttendancePercent !== null ? `, avg attendance ${d.avgAttendancePercent}%` : ''}`
    )
    return [
      `Live Institution Report:`,
      `- **Totals**: ${sum.totalStudents} students, ${sum.totalTeachers} teachers, ${sum.totalClasses} classes, ${sum.totalAttendanceRecords} attendance records (${sum.presentRecords} present, ${sum.lateRecords} late, ${sum.absentRecords} absent)`,
      ...deptLines,
    ].join('\n')
  }

  return [
    `Live Admin System Overview for **${context.viewer.name}**:`,
    `- **Students**: ${sum.totalStudents} (${sum.atRiskStudentsCount} at risk below ${sum.minAttendancePercent}%)`,
    `- **Teachers**: ${sum.totalTeachers} · **Classes**: ${sum.totalClasses}`,
    `- **Attendance Records**: ${sum.totalAttendanceRecords} (${sum.presentRecords} present, ${sum.lateRecords} late, ${sum.absentRecords} absent)`,
    `- **Active Alerts**: ${context.activeAlerts.length}`,
  ].join('\n')
}

export async function generateChatResponse({ user, message, aiConfigOverride = null }) {
  const trimmed = message.trim()
  const history = getUserChatList(user.id)

  const userEntry = {
    id: generateId('msg'),
    role: 'user',
    content: trimmed,
    timestamp: new Date().toISOString(),
  }
  history.push(userEntry)

  // Step 1: Enforce role-based access guard before accessing context or AI
  const accessCheck = checkRoleAccessForPrompt(user, trimmed)
  if (accessCheck.blocked) {
    const refusedEntry = {
      id: generateId('msg'),
      role: 'assistant',
      content: accessCheck.reason,
      restricted: true,
      provider: 'rbac-guard',
      timestamp: new Date().toISOString(),
    }
    history.push(refusedEntry)
    if (history.length > MAX_HISTORY_PER_USER) {
      history.splice(0, history.length - MAX_HISTORY_PER_USER)
    }
    appendAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'CHAT_ACCESS_RESTRICTED',
      resource: 'ai-chatbot',
      details: `Restricted out-of-scope query for role ${user.role}`,
    })
    return { userMessage: userEntry, assistantMessage: refusedEntry }
  }

  // Step 2: Build strictly role-scoped live context from the store
  const scopedContext = buildRoleScopedContext(user)
  const systemPrompt = buildSystemPrompt(user, scopedContext)
  const aiConfig = aiConfigOverride || env.ai

  let replyText = ''
  let providerUsed = 'grounded-live-data'

  // Step 3: Call external AI API when API key is configured in backend env
  if (aiConfig.apiKey) {
    const provider = resolveAiProvider(aiConfig)
    try {
      const result =
        provider === 'gemini'
          ? await callGeminiApi({
              apiKey: aiConfig.apiKey,
              model: aiConfig.model,
              baseUrl: aiConfig.apiBaseUrl,
              systemPrompt,
              history: history.slice(0, -1),
              prompt: trimmed,
              timeoutMs: aiConfig.timeoutMs,
            })
          : await callOpenAiCompatibleApi({
              apiKey: aiConfig.apiKey,
              model: aiConfig.model,
              baseUrl: aiConfig.apiBaseUrl,
              systemPrompt,
              history: history.slice(0, -1),
              prompt: trimmed,
              timeoutMs: aiConfig.timeoutMs,
            })

      replyText = result.reply
      providerUsed = result.provider
    } catch (err) {
      logger.warn('External AI API call failed; falling back to grounded live-data responder', {
        provider,
        error: err.message,
      })
      replyText = buildGroundedLocalReply(user, trimmed, scopedContext)
      providerUsed = 'grounded-live-data-fallback'
    }
  } else {
    replyText = buildGroundedLocalReply(user, trimmed, scopedContext)
  }

  const assistantEntry = {
    id: generateId('msg'),
    role: 'assistant',
    content: replyText,
    restricted: false,
    provider: providerUsed,
    timestamp: new Date().toISOString(),
  }
  history.push(assistantEntry)

  if (history.length > MAX_HISTORY_PER_USER) {
    history.splice(0, history.length - MAX_HISTORY_PER_USER)
  }

  return {
    userMessage: userEntry,
    assistantMessage: assistantEntry,
  }
}
