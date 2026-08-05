'use strict';
/*
 * PM2 进程配置 —— jijieji 平台三服务
 * 部署：pm2 start ecosystem.config.cjs
 * 保存：pm2 save
 * 开机自启：pm2 startup
 */
module.exports = {
  apps: [
    {
      name: 'user-center',
      cwd: './services/user-center',
      script: 'server.js',
      exec_mode: 'fork',
      node_args: '--experimental-sqlite',
      env: {
        PORT: 3001,
        HOST: '127.0.0.1',
        ALLOWED_ORIGINS: 'https://fly.jijieji.com,https://admin.jijieji.com,http://localhost:5173',
        COOKIE_DOMAIN: '.jijieji.com',
        COOKIE_SECURE: 'true',
      },
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      watch: false,
      error_file: './logs/user-center-error.log',
      out_file: './logs/user-center-out.log',
      merge_logs: true,
    },
    {
      name: 'base-data',
      cwd: './services/base-data',
      script: 'server.js',
      exec_mode: 'fork',
      node_args: '--experimental-sqlite',
      env: {
        PORT: 3002,
        HOST: '127.0.0.1',
        ALLOWED_ORIGINS: 'https://fly.jijieji.com,https://admin.jijieji.com,http://localhost:5173',
      },
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      watch: false,
      error_file: './logs/base-data-error.log',
      out_file: './logs/base-data-out.log',
      merge_logs: true,
    },
    {
      name: 'flyroutematrix',
      cwd: './services/flyroutematrix',
      script: 'server.js',
      exec_mode: 'fork',
      node_args: '--experimental-sqlite',
      env: {
        PORT: 3000,
        HOST: '127.0.0.1',
        USER_CENTER_URL: 'http://127.0.0.1:3001',
        BASE_DATA_URL: 'http://127.0.0.1:3002',
        BASE_DB_PATH: '../base-data/data/base.db',
      },
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      watch: false,
      error_file: './logs/flyroutematrix-error.log',
      out_file: './logs/flyroutematrix-out.log',
      merge_logs: true,
    },
  ],
};
