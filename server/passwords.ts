import bcrypt from "bcryptjs"

export function hashPassword(value: string): Promise<string> {
  return bcrypt.hash(value, 10)
}

export function checkPassword(value: string, hash: string): Promise<boolean> {
  return bcrypt.compare(value, hash)
}