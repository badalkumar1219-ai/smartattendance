import { S3Client } from '@aws-sdk/client-s3'
import { RekognitionClient } from '@aws-sdk/client-rekognition'
import { env } from './env.js'

/**
 * AWS integration configuration & SDK v3 clients.
 *
 * Authentication uses the AWS SDK v3 default credential provider chain
 * (EC2 Instance Metadata Service / IAM Role on EC2, or local AWS CLI profile/env).
 * No static AWS access keys are configured or hardcoded here.
 */
export const awsConfig = {
  enabled: env.aws.enabled,
  region: env.aws.region,
  authMode: 'ec2-iam-role-default-chain',
  s3: {
    bucket: env.aws.s3Bucket,
    facePrefix: 'faces/',
    exportsPrefix: 'exports/',
  },
  rekognition: {
    collectionId: env.aws.rekognitionCollectionId,
    confidenceThreshold: env.aws.rekognitionConfidenceThreshold,
    livenessEnabled: true,
  },
  dynamodb: {
    tablePrefix: env.aws.dynamoDbTablePrefix,
    tables: {
      users: `${env.aws.dynamoDbTablePrefix}users`,
      classes: `${env.aws.dynamoDbTablePrefix}classes`,
      attendance: `${env.aws.dynamoDbTablePrefix}attendance`,
      alerts: `${env.aws.dynamoDbTablePrefix}alerts`,
      settings: `${env.aws.dynamoDbTablePrefix}settings`,
      auditLogs: `${env.aws.dynamoDbTablePrefix}audit_logs`,
    },
  },
  sns: {
    topicArn: env.aws.snsTopicArn,
  },
}

let s3ClientInstance = null
let rekognitionClientInstance = null

/**
 * Returns a configured S3Client using the default AWS credential provider chain.
 */
export function getS3Client() {
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: awsConfig.region,
    })
  }
  return s3ClientInstance
}

/**
 * Returns a configured RekognitionClient using the default AWS credential provider chain.
 */
export function getRekognitionClient() {
  if (!rekognitionClientInstance) {
    rekognitionClientInstance = new RekognitionClient({
      region: awsConfig.region,
    })
  }
  return rekognitionClientInstance
}

export const s3Client = getS3Client()
export const rekognitionClient = getRekognitionClient()

/**
 * Returns status of AWS service integration for health checks and admin settings.
 */
export function getAwsIntegrationStatus() {
  return {
    mode: awsConfig.enabled ? 'aws' : 'in-memory-simulation',
    awsEnabled: awsConfig.enabled,
    region: awsConfig.region,
    authMode: awsConfig.authMode,
    services: {
      rekognition: {
        configured: awsConfig.enabled,
        collectionId: awsConfig.rekognition.collectionId,
        confidenceThreshold: awsConfig.rekognition.confidenceThreshold,
      },
      s3: {
        configured: awsConfig.enabled,
        bucket: awsConfig.s3.bucket,
      },
      dynamodb: {
        configured: awsConfig.enabled,
        tables: awsConfig.dynamodb.tables,
      },
      sns: {
        configured: Boolean(awsConfig.enabled && awsConfig.sns.topicArn),
      },
    },
  }
}
