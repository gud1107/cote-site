/*
 * 로그인과 기록 맞추기. 하루 한 생각·면접 말하기·코테 연습장이 똑같은 이 파일을 쓴다(고치면 세 곳에 같이 넣는다).
 * 서버는 영어 연습장의 것이다. 각 사이트의 vercel.json이 /api를 그리로 넘겨서, 아이디 하나로 네 사이트에 로그인한다.
 *
 * 기록은 늘 이 브라우저에 먼저 저장하고, 계정에는 뒤따라 올린다. 그래서 인터넷이 없어도 쓸 수 있다.
 * base는 마지막으로 계정과 맞춘 때의 항목별 표시다. 이것과 견주면 어느 쪽이 고치거나 지웠는지 알 수 있어서,
 * 두 기기가 함께 고친 항목만 merge로 합치고 나머지는 고친 쪽을 따른다.
 */
const TRIES = 6
const PROVIDERS = { google: '구글', kakao: '카카오', naver: '네이버', github: '깃허브' }
const ERRORS = {
  bad_name: '아이디는 영어 소문자, 숫자, 밑줄(_)로 3~20자까지 쓸 수 있어요.',
  bad_password: '비밀번호는 8자 이상으로 정해 주세요.',
  name_taken: '이미 쓰고 있는 아이디예요. 내 아이디가 맞으면 로그인을, 아니면 다른 아이디를 골라 주세요.',
  wrong_login: '아이디나 비밀번호가 맞지 않아요.',
  too_many: '시도가 너무 많았어요. 잠시 뒤에 다시 해 주세요.',
}
const OUTCOMES = {
  cancelled: '로그인을 취소했어요.',
  expired: '시간이 지나서 로그인하지 못했어요. 다시 눌러 주세요.',
  failed: '소셜 로그인을 마치지 못했어요. 다시 해 보고, 계속 안 되면 아이디로 로그인해 주세요.',
}
const STATUS = {
  idle: '모든 기록이 계정에 저장됐어요.',
  saving: '계정에 저장하고 있어요…',
  offline: '지금은 계정에 연결하지 못했어요. 기록은 이 브라우저에 있고, 연결되면 저절로 올라가요.',
  full: '이 브라우저의 저장 공간이 모자라서 계정의 기록을 다 받지 못했어요.',
  'signed-out': '로그인이 풀렸어요. 다시 로그인하면 이어서 저장돼요.',
}

/** 값이 바뀌었는지 보는 53비트 표시(cyrb53) */
function hash(v) {
  const s = JSON.stringify(v) ?? ''
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** 기록은 { 묶음: { 이름: 값 } } 모양이다. 항목마다 표시를 만든다 */
export function marksOf(data) {
  const out = {}
  for (const [name, items] of Object.entries(data)) for (const [id, v] of Object.entries(items ?? {})) if (v !== undefined) out[`${name}|${id}`] = hash(v)
  return out
}
const size = (o) => Object.keys(o).length
const same = (a, b) => size(a) === size(b) && Object.keys(a).every((k) => a[k] === b[k])

/** 한쪽만 고치거나 지운 항목은 그쪽을 따르고, 양쪽이 다르게 고친 항목만 merge에 넘긴다 */
export function threeWay(mine, theirs, base, merge) {
  const kept = {}
  const clash = {}
  let clashes = 0
  for (const name of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const m = mine[name] ?? {}
    const o = theirs[name] ?? {}
    kept[name] = {}
    clash[name] = {}
    for (const id of new Set([...Object.keys(m), ...Object.keys(o)])) {
      const was = base[`${name}|${id}`]
      const a = m[id] === undefined ? undefined : hash(m[id])
      const b = o[id] === undefined ? undefined : hash(o[id])
      const take = a === was && a !== b ? o[id] : b === was || a === b ? m[id] : (m[id] ?? o[id])
      if (take !== undefined) kept[name][id] = take
      if (a !== was && b !== was && a !== b && a !== undefined && b !== undefined) {
        clash[name][id] = o[id]
        clashes++
      }
    }
  }
  return clashes ? merge(kept, clash) : kept
}

/** 상태 0은 답을 받지 못한 것(인터넷이 없거나 서버가 멈춤) */
async function request(method, action, body) {
  const text = body === undefined ? undefined : JSON.stringify(body)
  try {
    const res = await fetch(`/api/${action}`, {
      method, body: text, headers: text ? { 'content-type': 'application/json' } : undefined, keepalive: !!text && text.length < 20_000,
    })
    if (!res.headers.get('content-type')?.includes('json')) return { status: 0, body: {} }
    return { status: res.status, body: await res.json() }
  } catch {
    return { status: 0, body: {} }
  }
}
const messageOf = (r) => ERRORS[r.body.error] ?? '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'

/**
 * app      서버에서 쓰는 이름(cote, thought, interview)
 * key      이 브라우저에 로그인 상태를 적는 이름
 * read()   지금 기록 전체
 * write(d) 기록 전체를 d로 바꾼다. 다 저장하지 못하면 false
 * merge(a, b)  양쪽이 다르게 고친 항목(b)을 a에 합친다
 * counted  "몇 개 추가"를 셀 묶음 이름들
 * page     소셜 로그인에서 돌아와 열 주소(# 뒤)
 * wait     저장한 뒤 계정에 올리기까지 기다리는 밀리초
 */
export function createAccount({ app, key, read, write, merge, counted, page = '', wait = 800 }) {
  /** 인터넷 없이 여는 파일에는 서버가 없다 */
  const online = typeof location !== 'undefined' && location.protocol.startsWith('http')
  const listeners = new Set()
  let state = { name: '', status: 'idle', notice: '' }
  /** 로그인하기 전에 이 브라우저에서 공부한 것. 계정에 들어가는 동안만 있다 */
  let guest = null
  let known = 0

  function readMeta() {
    try {
      const m = JSON.parse(localStorage.getItem(key) ?? 'null')
      return m && typeof m.name === 'string' && Number.isInteger(m.rev) && m.base ? m : null
    } catch {
      return null
    }
  }
  function writeMeta(m) {
    try {
      if (m) localStorage.setItem(key, JSON.stringify(m))
      else localStorage.removeItem(key)
      return true
    } catch {
      return false
    }
  }
  function publish(change) {
    state = { ...state, ...change, name: readMeta()?.name ?? '' }
    listeners.forEach((l) => l())
  }

  let running = null
  let again = false
  function sync() {
    if (!online) return Promise.resolve()
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      do {
        again = false
        await once()
      } while (again)
    })().finally(() => (running = null))
    return running
  }

  async function once() {
    for (let i = 0; i < TRIES; i++) {
      let meta = readMeta()
      if (!meta) return publish({ status: 'idle' })
      const data = read()
      const marks = marksOf(data)
      // 기록이 통째로 사라졌는데 지운 적이 없으면 지운 것으로 보지 않고 다시 받는다
      if (!size(marks) && size(meta.base) && !meta.wiped) meta = { name: meta.name, rev: 0, base: {} }
      const dirty = !same(marks, meta.base)
      publish({ status: 'saving' })
      const reply = dirty ? await request('PUT', 'save', { app, rev: meta.rev, data }) : await request('GET', `save?app=${app}`)
      // 기다리는 사이 로그아웃했거나 다른 탭이 먼저 맞췄을 수 있다
      const now = readMeta()
      if (!now || now.name !== meta.name) return publish({ status: 'idle' })
      if (reply.status === 401) return publish({ status: 'signed-out' })
      if (now.rev !== meta.rev && meta.rev) continue
      const rev = Number(reply.body.rev)

      if (dirty && reply.status === 200) {
        if (!writeMeta({ name: meta.name, rev, base: marks })) return publish({ status: 'full' })
        if (guest) tell()
        if (same(marksOf(read()), marks)) return publish({ status: 'idle' })
        continue
      }
      if (dirty ? reply.status !== 409 : reply.status !== 200) return publish({ status: 'offline' })
      if (!dirty && rev === meta.rev) {
        if (guest) tell()
        return publish({ status: 'idle' })
      }

      const theirs = reply.body.data ?? {}
      const base = marksOf(theirs)
      if (guest) known = [...guest].filter((k) => k in base).length
      if (!write(threeWay(read(), theirs, meta.base, merge))) return publish({ status: 'full' })
      if (!writeMeta({ name: meta.name, rev, base })) return publish({ status: 'full' })
    }
    publish({ status: 'offline' })
  }
  function tell() {
    const added = guest.size - known
    guest = null
    publish({
      notice: known === 0 ? `이 브라우저의 기록 ${added}개를 계정에 넣었어요.`
        : added === 0 ? `이 브라우저의 기록 ${known}개는 모두 계정에 이미 있었어요. 두 번 세지 않았어요.`
        : `이 브라우저의 기록 가운데 ${added}개를 새로 넣었고, ${known}개는 계정에 이미 있어서 하나로 합쳤어요.`,
    })
  }

  async function enter(name) {
    const old = readMeta()
    guest = null
    known = 0
    if (old?.name !== name) {
      // 다른 사람의 기록이 이 계정에 섞이면 안 된다. 로그인하지 않고 공부한 것만 가지고 들어간다
      if (old) write({})
      const mine = read()
      const own = new Set(counted.flatMap((n) => Object.keys(mine[n] ?? {}).map((id) => `${n}|${id}`)))
      if (!old && own.size) guest = own
      writeMeta({ name, rev: 0, base: {} })
    }
    publish({ notice: '' })
    await sync()
  }
  const clean = () => {
    const meta = readMeta()
    return !meta || same(marksOf(read()), meta.base)
  }

  async function finishSocial() {
    const how = new URLSearchParams(location.search).get('login')
    if (!how) return sync()
    history.replaceState(null, '', location.pathname + page)
    dispatchEvent(new HashChangeEvent('hashchange'))
    if (how === 'ok' || how === 'linked') {
      const me = await request('GET', 'me')
      if (me.status === 200) return enter(String(me.body.name))
    }
    publish({ notice: OUTCOMES[how] ?? OUTCOMES.failed })
  }

  let timer
  const api = {
    online,
    get: () => state,
    subscribe(l) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    sync,
    /** 기록을 저장할 때마다 부른다 */
    changed() {
      if (!online || !readMeta()) return
      clearTimeout(timer)
      timer = setTimeout(sync, wait)
    },
    /** 본인이 [모두 지우기]를 눌렀을 때, 지우기 바로 전에 부른다 */
    wiping() {
      const meta = readMeta()
      if (meta) writeMeta({ ...meta, wiped: true })
    },
    async signIn(kind, name, password) {
      const reply = await request('POST', kind, { name, password })
      if (reply.status !== 200) return messageOf(reply)
      await enter(String(reply.body.name))
      return ''
    },
    async signOut() {
      await sync()
      if (!clean() && !confirm('아직 계정에 올리지 못한 기록이 있어요. 지금 로그아웃하면 그 기록은 사라져요. 그래도 로그아웃할까요?')) return
      await request('POST', 'logout', {})
      writeMeta(null)
      // 계정에 남아 있다. 여기 두면 이 브라우저를 다음에 쓰는 사람에게 보인다
      write({})
      publish({ status: 'idle', notice: '' })
    },
    start() {
      if (!online) return
      publish({})
      document.addEventListener('visibilitychange', () => readMeta() && sync())
      addEventListener('online', () => sync())
      addEventListener('storage', (e) => (e.key === key || e.key === null) && publish({}))
      void finishSocial()
    },
    box: (classes) => accountBox(api, app, classes),
  }
  return api
}

/** 로그인 칸. 세 사이트의 화면 방식이 달라서 DOM으로 바로 그린다. classes는 사이트마다 다른 단추 모양 */
function accountBox(account, app, { main = '', plain = '', link = '', note = '' } = {}) {
  const el = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props)
    e.append(...kids.filter(Boolean))
    return e
  }
  const box = el('section', { className: 'account' })
  box.setAttribute('aria-label', '계정')
  if (!account.online) {
    box.append(el('p', { className: note }, '인터넷 없이 여는 파일이라 로그인은 없어요. QR로 휴대폰 사이트에 보내면, 거기 로그인된 계정에 합쳐져요.'))
    return box
  }
  const say = el('p', { className: 'account-say' })
  say.setAttribute('role', 'status')
  const social = el('div', { className: 'account-social' })
  let kind = 'login'
  let shown

  function form() {
    const name = el('input', { name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true })
    const pass = el('input', { name: 'password', type: 'password', required: true, autocomplete: kind === 'login' ? 'current-password' : 'new-password' })
    const go = el('button', { type: 'submit', className: main }, kind === 'login' ? '로그인' : '회원가입')
    const bad = el('p', { className: 'account-bad' })
    bad.setAttribute('role', 'alert')
    const other = el('button', { type: 'button', className: link }, kind === 'login' ? '처음이에요. 회원가입하기' : '아이디가 있어요. 로그인하기')
    other.onclick = () => {
      kind = kind === 'login' ? 'signup' : 'login'
      shown = undefined
      draw()
      box.querySelector('input').focus()
    }
    const f = el('form', { className: 'account-form' },
      el('label', {}, '아이디', name), el('label', {}, kind === 'login' ? '비밀번호' : '비밀번호 (8자 이상)', pass), bad, go, other)
    f.onsubmit = async (e) => {
      e.preventDefault()
      go.disabled = true
      bad.textContent = await account.signIn(kind, name.value.trim().toLowerCase(), pass.value)
      go.disabled = false
    }
    return f
  }
  async function drawSocial() {
    const { body } = await request('GET', 'providers')
    const kakao = /KAKAOTALK/i.test(navigator.userAgent)
    const list = (Array.isArray(body.providers) ? body.providers : []).filter((p) => PROVIDERS[p])
    social.replaceChildren(...list.map((p) => el('a', { className: `${plain} account-${p}`, href: `/api/oauth-start?provider=${p}&app=${app}` }, `${PROVIDERS[p]}로 로그인`)))
    if (kakao && list.includes('google')) social.append(el('p', { className: note }, '구글은 카카오톡 안에서 로그인을 막아요. 평소 쓰는 브라우저로 열어 주세요.'))
  }
  function draw() {
    const { name, status, notice } = account.get()
    const view = name && status !== 'signed-out' ? name : ''
    if (shown !== view) {
      shown = view
      if (view) {
        const out = el('button', { type: 'button', className: plain }, '로그아웃')
        out.onclick = async () => {
          out.disabled = true
          await account.signOut()
          out.disabled = false
        }
        box.replaceChildren(el('h2', {}, `${view} 계정`), say, out,
          el('p', { className: note }, '소셜 계정 연결과 계정 삭제는 ', el('a', { href: 'https://english-notebook-cyan.vercel.app/#/account' }, '영어 연습장의 계정 화면'), '에서 해요.'))
      } else {
        box.replaceChildren(el('h2', {}, kind === 'login' ? '로그인' : '회원가입'),
          el('p', { className: note }, '로그인하면 휴대폰과 PC가 같은 기록을 써요. 영어·코테·하루 한 생각·면접 연습이 아이디 하나를 같이 써요. 여기서 이미 공부한 기록은 계정에 합쳐지고, 겹치는 것은 한 번만 남아요.'),
          say, form(), social)
        void drawSocial()
      }
    }
    say.textContent = [notice, view || status === 'signed-out' ? STATUS[status] : ''].filter(Boolean).join(' ')
  }
  const stop = account.subscribe(() => (box.isConnected || !box.dataset.on ? draw() : stop()))
  draw()
  requestAnimationFrame(() => (box.dataset.on = '1'))
  return box
}
