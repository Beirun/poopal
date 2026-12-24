import { z } from 'zod'

const email = z.email().max(254)

export const SignInSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
})
export type SignIn = z.infer<typeof SignInSchema>

/** FR-072. Better Auth accepts passwords of 8 to 128 characters. */
export const SignUpSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(60),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(128),
})
export type SignUp = z.infer<typeof SignUpSchema>
