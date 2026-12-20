module.exports = {
  apps: [
    {
      name: 'smart-attendance-api',
      script: 'src/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
        APP_MODE: 'live',
        USE_AWS: 'true',
        AWS_REGION: 'ap-south-1',
        AWS_S3_BUCKET: 'smart-attendance-students',
        AWS_REKOGNITION_COLLECTION_ID: 'smart-attendance-students',
      },
    },
  ],
}
