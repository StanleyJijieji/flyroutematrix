<script setup>
import { ref } from 'vue'
import { USER_CENTER_URL, setToken } from '../api.js'

const emit = defineEmits(['done'])

const mode = ref('login') // login | register | reset
const email = ref('')
const password = ref('')
const code = ref('')
const newPassword = ref('')
const error = ref('')
const info = ref('')
const loading = ref(false)
const codeSent = ref(false)

function switchMode(m) {
  mode.value = m
  error.value = ''
  info.value = ''
  codeSent.value = false
  code.value = ''
}

// 调用 user-center API（跨域，user-center 已配 CORS）
async function ucPost(path, data) {
  const res = await fetch(`${USER_CENTER_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`)
  return json
}

async function sendCode(type) {
  error.value = ''
  info.value = ''
  if (!email.value) {
    error.value = '请输入邮箱'
    return
  }
  loading.value = true
  try {
    const res = await ucPost('/api/auth/send-code', { email: email.value, type })
    codeSent.value = true
    info.value = res.devCode ? `验证码：${res.devCode}（开发模式）` : (res.message || '验证码已发送')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function doLogin() {
  error.value = ''
  info.value = ''
  if (!email.value || !password.value) {
    error.value = '请填写邮箱和密码'
    return
  }
  loading.value = true
  try {
    const res = await ucPost('/api/auth/login', { email: email.value, password: password.value })
    setToken(res.token)
    emit('done')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function doRegister() {
  error.value = ''
  if (!email.value || !code.value || !password.value) {
    error.value = '请填写所有字段'
    return
  }
  loading.value = true
  try {
    const res = await ucPost('/api/auth/register', {
      email: email.value,
      code: code.value,
      password: password.value,
    })
    setToken(res.token)
    emit('done')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function doReset() {
  error.value = ''
  if (!email.value || !code.value || !newPassword.value) {
    error.value = '请填写所有字段'
    return
  }
  loading.value = true
  try {
    await ucPost('/api/auth/reset', {
      email: email.value,
      code: code.value,
      newPassword: newPassword.value,
    })
    info.value = '密码已重置，请登录'
    error.value = ''
    mode.value = 'login'
    codeSent.value = false
    code.value = ''
    newPassword.value = ''
    password.value = ''
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="auth-wrap">
    <div class="auth-card">
      <h2 class="auth-title">优飞极解</h2>

      <div class="mode-switch">
        <button
          class="mode-btn"
          :class="{ active: mode === 'login' }"
          type="button"
          @click="switchMode('login')"
        >
          登录
        </button>
        <button
          class="mode-btn"
          :class="{ active: mode === 'register' }"
          type="button"
          @click="switchMode('register')"
        >
          注册
        </button>
        <button
          class="mode-btn"
          :class="{ active: mode === 'reset' }"
          type="button"
          @click="switchMode('reset')"
        >
          重置密码
        </button>
      </div>

      <div v-if="error" class="msg msg-error">{{ error }}</div>
      <div v-if="info" class="msg msg-info">{{ info }}</div>

      <div class="field">
        <label>邮箱</label>
        <input v-model="email" class="input" type="email" placeholder="email@example.com" />
      </div>

      <!-- LOGIN -->
      <template v-if="mode === 'login'">
        <div class="field">
          <label>密码</label>
          <input
            v-model="password"
            class="input"
            type="password"
            placeholder="密码"
            @keyup.enter="doLogin"
          />
        </div>
        <button class="btn btn-primary" type="button" :disabled="loading" @click="doLogin">
          {{ loading ? '处理中…' : '登录' }}
        </button>
      </template>

      <!-- REGISTER -->
      <template v-else-if="mode === 'register'">
        <div class="field code-row">
          <div class="code-input">
            <label>验证码</label>
            <input v-model="code" class="input" type="text" placeholder="验证码" />
          </div>
          <button
            class="btn btn-secondary code-btn"
            type="button"
            :disabled="loading"
            @click="sendCode('register')"
          >
            发送验证码
          </button>
        </div>
        <div class="field">
          <label>密码</label>
          <input v-model="password" class="input" type="password" placeholder="设置密码" />
        </div>
        <button class="btn btn-primary" type="button" :disabled="loading" @click="doRegister">
          {{ loading ? '处理中…' : '注册' }}
        </button>
      </template>

      <!-- RESET -->
      <template v-else>
        <div class="field code-row">
          <div class="code-input">
            <label>验证码</label>
            <input v-model="code" class="input" type="text" placeholder="验证码" />
          </div>
          <button
            class="btn btn-secondary code-btn"
            type="button"
            :disabled="loading"
            @click="sendCode('reset')"
          >
            发送验证码
          </button>
        </div>
        <div class="field">
          <label>新密码</label>
          <input
            v-model="newPassword"
            class="input"
            type="password"
            placeholder="新密码"
            @keyup.enter="doReset"
          />
        </div>
        <button class="btn btn-primary" type="button" :disabled="loading" @click="doReset">
          {{ loading ? '处理中…' : '重置密码' }}
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.auth-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}

.auth-card {
  width: 360px;
  max-width: 90vw;
  background: #0f0f0f;
  border: 1px solid #1f1f1f;
  border-radius: 8px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.auth-title {
  font-size: 20px;
  font-weight: 600;
  color: #ffaa00;
  text-align: center;
  margin-bottom: 4px;
}

.mode-switch {
  display: flex;
  gap: 4px;
  background: #0a0a0a;
  border: 1px solid #1f1f1f;
  border-radius: 6px;
  padding: 3px;
}

.mode-btn {
  flex: 1;
  padding: 6px 4px;
  font-size: 13px;
  color: #6b7280;
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.mode-btn:hover {
  color: #e0e0e0;
}

.mode-btn.active {
  color: #e0e0e0;
  background: #1f1f1f;
}

.msg {
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 4px;
}

.msg-error {
  color: #ef4444;
  background: #1a1010;
  border: 1px solid #3a1f1f;
}

.msg-info {
  color: #22c55e;
  background: #0f1a10;
  border: 1px solid #1f3a1f;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field label {
  font-size: 12px;
  color: #6b7280;
}

.input {
  width: 100%;
  padding: 7px 10px;
  font-size: 13px;
  color: #e0e0e0;
  background: #0a0a0a;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
}

.input:focus {
  outline: none;
  border-color: #ffaa00;
}

.input::placeholder {
  color: #4b5563;
}

.code-row {
  flex-direction: row;
  align-items: flex-end;
  gap: 8px;
}

.code-input {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.code-btn {
  white-space: nowrap;
  flex-shrink: 0;
}

.btn {
  padding: 8px 16px;
  font-size: 13px;
  color: #e0e0e0;
  background: #1f1f1f;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.btn:hover {
  background: #2a2a2a;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  color: #0a0a0a;
  background: #ffaa00;
  border-color: #ffaa00;
  font-weight: 600;
}

.btn-primary:hover {
  background: #ffbb33;
}

.btn-secondary {
  background: #141414;
}
</style>
