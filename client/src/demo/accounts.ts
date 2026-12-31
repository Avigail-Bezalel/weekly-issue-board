import { ApiError, type api } from '../api'
import { accountView, boardView, currentUser, emptyBoard, findItem, newId, save, state, type DemoUser } from './state'

function admin() {
  const user = currentUser()
  if (!user.admin) throw new ApiError(403, 'Administrator access required.')
  return user
}

function managed(id: string, allowSelf = true) {
  if (admin().id === id && !allowSelf) throw new ApiError(400, 'Choose another demo account.')
  return findItem(state.users, id)
}

function usernameFor(value: string, id?: string) {
  const name = value.trim().toLowerCase()
  if (state.users.some(user => user.id !== id && user.username === name)) throw new ApiError(400, 'Username already in use.')
  return name
}

async function pinDigest(id: string, pin: string) {
  const bytes = new TextEncoder().encode(id + ':' + pin)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
}

const matchesPin = async (user: DemoUser, pin: string) =>
  user.pinDigest ? await pinDigest(user.id, pin) === user.pinDigest : pin === '1234'

function clearParticipants(user: DemoUser) {
  for (const board of state.boards) {
    if (user.enabled && user.boardKeys.includes(board.key)) continue
    for (const event of board.events) event.participantIds = event.participantIds.filter(id => id !== user.id)
  }
}

type AccountMethods = 'me' | 'login' | 'logout' | 'changePin' | 'boards' | 'adminBoards' | 'adminUsers' |
  'createBoard' | 'createUser' | 'updateUserProfile' | 'updateUserBoards' | 'updateUserStatus' | 'resetPin' | 'deleteUser'

export const accountApi: Pick<typeof api, AccountMethods> = {
  me: async () => accountView(currentUser()),
  login: async (username, pin) => {
    const user = state.users.find(item => item.enabled && item.username === username.trim().toLowerCase())
    if (!user || !await matchesPin(user, pin)) throw new ApiError(401, 'Incorrect demo username or PIN.')
    state.signedInId = user.id
    return save(accountView(user))
  },
  logout: async () => {
    state.signedInId = null
    save(undefined)
  },
  changePin: async (currentPin, newPin) => {
    const user = currentUser()
    if (!await matchesPin(user, currentPin)) throw new ApiError(400, 'The current demo PIN is incorrect.')
    user.pinDigest = await pinDigest(user.id, newPin)
    user.pinChangeRequired = false
    return save(accountView(user))
  },
  boards: async () => accountView(currentUser()).boards,
  adminBoards: async () => {
    const user = admin()
    return state.boards.map(board => boardView(board, user))
  },
  adminUsers: async () => {
    admin()
    return state.users.map(accountView)
  },
  createBoard: async name => {
    const user = admin()
    if (state.boards.some(board => board.name.toLowerCase() === name.toLowerCase())) throw new ApiError(400, 'Board name already in use.')
    const id = newId()
    const board = emptyBoard(id, id, name, user.id)
    user.boardKeys.push(board.key)
    state.boards.push(board)
    return save(boardView(board, user))
  },
  createUser: async input => {
    admin()
    const id = newId()
    const digest = await pinDigest(id, input.initialPin)
    const user = { id, username: usernameFor(input.username), displayName: input.displayName, boardKeys: input.boardKeys,
      enabled: true, admin: false, pinChangeRequired: true, pinDigest: digest }
    state.users.push(user)
    return save(accountView(user))
  },
  updateUserProfile: async (id, input) => {
    const user = managed(id)
    if (user.id === currentUser().id && (input.admin !== user.admin || input.username !== user.username)) {
      throw new ApiError(400, 'Your demo username and role must stay the same.')
    }
    Object.assign(user, input, { username: usernameFor(input.username, id) })
    return save(accountView(user))
  },
  updateUserBoards: async (id, boardKeys) => {
    const user = managed(id)
    user.boardKeys = boardKeys
    clearParticipants(user)
    return save(accountView(user))
  },
  updateUserStatus: async (id, enabled) => {
    const user = managed(id, false)
    user.enabled = enabled
    clearParticipants(user)
    return save(accountView(user))
  },
  resetPin: async (id, initialPin) => {
    const user = managed(id, false)
    user.pinDigest = await pinDigest(id, initialPin)
    user.pinChangeRequired = true
    return save(accountView(user))
  },
  deleteUser: async id => {
    const user = managed(id, false)
    user.enabled = false
    clearParticipants(user)
    for (const board of state.boards) {
      if (board.ownerId === id) {
        const owner = currentUser()
        board.ownerId = owner.id
        if (!owner.boardKeys.includes(board.key)) owner.boardKeys.push(board.key)
      }
      board.events = board.events.filter(event => event.creatorId !== id)
      for (const event of board.events) {
        if (event.assignedUserId === id) event.assignedUserId = null
        for (const override of Object.values(event.overrides)) {
          if (override?.assignedUserId === id) override.assignedUserId = null
        }
      }
      for (const template of board.templates) if (template.defaultAssigneeId === id) template.defaultAssigneeId = null
      for (const task of board.tasks) if (task.assigneeId === id) task.assigneeId = null
    }
    state.users = state.users.filter(user => user.id !== id)
    save(undefined)
  },
}
