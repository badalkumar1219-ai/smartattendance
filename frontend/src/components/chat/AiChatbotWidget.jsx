import { useState, useEffect, useRef } from 'react'
import {
  Bot,
  Send,
  X,
  Trash2,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
  MessageSquare,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../../context/AuthContext'
import { chatApi, getStoredToken } from '../../services/api'

const QUICK_PROMPTS = {
  student: [
    'What is my overall attendance?',
    'Show my subject breakdown',
    'Am I at risk in any subject?',
    'Show my recent attendance history',
  ],
  teacher: [
    'Summarize my classes attendance',
    'Which students are at risk or absent?',
    'How do I mark class attendance?',
  ],
  admin: [
    'Give me the institution summary',
    'Show department attendance report',
    'List at-risk students and active alerts',
  ],
}

const ROLE_META = {
  student: {
    label: 'Student Scope',
    accent: 'bg-blue-600 hover:bg-blue-700',
    badge: 'bg-blue-500/20 text-blue-100',
    greeting:
      'Ask me about your live attendance percentage, subject breakdown, recent records, or how SmartAttend works.',
  },
  teacher: {
    label: 'Teacher Scope',
    accent: 'bg-purple-600 hover:bg-purple-700',
    badge: 'bg-purple-500/20 text-purple-100',
    greeting:
      'Ask me about your assigned classes, enrolled student attendance, at-risk alerts, or class reports.',
  },
  admin: {
    label: 'Admin Scope',
    accent: 'bg-slate-800 hover:bg-slate-900',
    badge: 'bg-white/15 text-slate-100',
    greeting:
      'Ask me for live institution-wide attendance reports, department breakdowns, active alerts, or system summaries.',
  },
}

/**
 * Safely renders simple markdown-style bold (**text**) and line breaks without innerHTML.
 */
function FormattedMessage({ text }) {
  const lines = String(text || '').split('\n')
  return (
    <div className="space-y-1">
      {lines.map((line, idx) => {
        const isBullet = line.trim().startsWith('- ')
        const content = isBullet ? line.trim().slice(2) : line
        const parts = content.split(/(\*\*[^*]+\*\*)/g)

        const rendered = parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={pIdx} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            )
          }
          return <span key={pIdx}>{part}</span>
        })

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 flex-shrink-0" />
              <span>{rendered}</span>
            </div>
          )
        }
        return <p key={idx}>{rendered}</p>
      })}
    </div>
  )
}

export default function AiChatbotWidget() {
  const { user } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const messagesEndRef = useRef(null)

  const role = user?.role || 'student'
  const meta = ROLE_META[role] || ROLE_META.student
  const prompts = QUICK_PROMPTS[role] || QUICK_PROMPTS.student

  useEffect(() => {
    if (!isOpen || !user) return

    let cancelled = false
    async function loadHistory() {
      if (!getStoredToken()) {
        setError('Please sign in through the backend session to use the live AI assistant.')
        return
      }
      setLoadingHistory(true)
      setError('')
      try {
        const res = await chatApi.getHistory()
        if (!cancelled) {
          setMessages(res?.data?.messages || [])
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load chat history.')
        }
      } finally {
        if (!cancelled) setLoadingHistory(false)
      }
    }

    loadHistory()
    return () => {
      cancelled = true
    }
  }, [isOpen, user])

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, sending, isOpen])

  const sendPrompt = async (textToSend) => {
    const trimmed = String(textToSend || '').trim()
    if (!trimmed || sending) return

    if (!getStoredToken()) {
      setError('Active backend authentication is required for real-time AI answers.')
      return
    }

    setError('')
    const optimisticId = `tmp-${Date.now()}`
    const optimisticMsg = {
      id: optimisticId,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, optimisticMsg])
    setInput('')
    setSending(true)

    try {
      const res = await chatApi.sendMessage(trimmed)
      const { userMessage, assistantMessage } = res.data
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        userMessage,
        assistantMessage,
      ])
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
      setInput(trimmed)
      setError(err.message || 'Failed to get AI response.')
    } finally {
      setSending(false)
    }
  }

  const handleClear = async () => {
    if (sending || messages.length === 0) return
    setError('')
    try {
      await chatApi.clearHistory()
      setMessages([])
    } catch (err) {
      setError(err.message || 'Unable to clear chat history.')
    }
  }

  const formatTime = (iso) => {
    if (!iso) return ''
    try {
      return new Date(iso).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return ''
    }
  }

  return (
    <>
      {/* Floating launcher button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open SmartAttend AI Assistant"
          className={clsx(
            'fixed bottom-5 right-5 z-40 flex items-center gap-2.5 px-4 py-3 rounded-full text-white shadow-xl transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500',
            meta.accent
          )}
        >
          <Sparkles size={18} />
          <span className="text-sm font-semibold hidden sm:inline">AI Assistant</span>
          <MessageSquare size={16} className="sm:hidden" />
        </button>
      )}

      {/* Chat Drawer */}
      {isOpen && (
        <section
          aria-label="SmartAttend AI Chatbot"
          className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[410px] h-[min(610px,84vh)] bg-white rounded-2xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-primary-600 to-indigo-600 px-4 py-3.5 text-white flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
                <Bot size={20} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold truncate">SmartAttend AI</h3>
                  <span className={clsx('text-[10px] font-semibold px-2 py-0.5 rounded-full', meta.badge)}>
                    {meta.label}
                  </span>
                </div>
                <p className="text-[11px] text-blue-100 truncate">
                  Live database answers · Role-restricted
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={handleClear}
                disabled={sending || messages.length === 0}
                title="Clear conversation"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 disabled:opacity-40 transition-colors"
              >
                <Trash2 size={15} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close chat"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/70">
            {/* Initial Role Welcome Card */}
            <div className="bg-white border border-gray-100 rounded-xl p-3.5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-800 mb-1">
                <ShieldCheck size={14} className="text-primary-600" />
                <span>Signed in as {user?.name} ({role})</span>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">{meta.greeting}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {prompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={sending}
                    onClick={() => sendPrompt(p)}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 hover:bg-primary-100 transition-colors text-left"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {loadingHistory && (
              <p className="text-center text-xs text-gray-400 py-2">
                Loading conversation history…
              </p>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  className={clsx(
                    'flex flex-col max-w-[88%]',
                    isUser ? 'ml-auto items-end' : 'mr-auto items-start'
                  )}
                >
                  <div
                    className={clsx(
                      'rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm',
                      isUser
                        ? 'bg-primary-600 text-white rounded-br-sm'
                        : msg.restricted
                          ? 'bg-amber-50 border border-amber-200 text-amber-900 rounded-bl-sm'
                          : 'bg-white border border-gray-100 text-gray-800 rounded-bl-sm'
                    )}
                  >
                    {msg.restricted && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 mb-1">
                        <ShieldAlert size={12} /> Role Restriction Enforced
                      </div>
                    )}
                    <FormattedMessage text={msg.content} />
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1 px-1">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
              )
            })}

            {/* Loading / Typing Indicator */}
            {sending && (
              <div className="flex items-start mr-auto max-w-[80%]">
                <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Error banner */}
          {error && (
            <div className="px-3.5 py-2 bg-red-50 border-t border-red-100 flex items-center gap-2 text-xs text-red-700">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span className="truncate flex-1">{error}</span>
            </div>
          )}

          {/* Input bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendPrompt(input)
            }}
            className="p-3 bg-white border-t border-gray-100 flex items-center gap-2 flex-shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask about attendance, reports, or help…"
              className="input py-2 text-xs flex-1"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="btn-primary px-3 py-2 rounded-lg flex-shrink-0"
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      )}
    </>
  )
}
