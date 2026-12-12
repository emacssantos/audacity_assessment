import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (error, key) => {
      if (error) {
        reject(error)
        return
      }
      resolve(key as Buffer)
    })
  })
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const key = await deriveKey(password, salt)
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`
}

export function hashPasswordSync(password: string) {
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, KEY_LENGTH)
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`
}

export async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, saltHex, keyHex] = storedHash.split('$')
  if (algorithm !== 'scrypt' || !saltHex || !keyHex) return false

  const expectedKey = Buffer.from(keyHex, 'hex')
  if (expectedKey.length !== KEY_LENGTH) return false

  const actualKey = await deriveKey(password, Buffer.from(saltHex, 'hex'))
  return timingSafeEqual(actualKey, expectedKey)
}
