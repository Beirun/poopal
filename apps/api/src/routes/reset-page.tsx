import { Hono } from 'hono'

const STYLE = `
  :root { color-scheme: light dark; }
  body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 24px 16px; display: grid; place-items: start center; }
  main { width: 100%; max-width: 360px; }
  h1 { font-size: 1.25rem; margin: 0 0 12px; }
  p { line-height: 1.5; }
  label { display: block; margin: 12px 0 4px; font-size: 0.9rem; }
  input[type=password] { width: 100%; box-sizing: border-box; padding: 12px; font-size: 1rem; border: 1px solid #888; border-radius: 8px; }
  button { margin-top: 16px; width: 100%; padding: 12px; font-size: 1rem; border: 0; border-radius: 8px; background: #111; color: #fff; }
  .message { margin-top: 12px; min-height: 1.5em; }
`

const SCRIPT = `
  const form = document.getElementById('reset-form')
  const message = document.getElementById('message')
  form?.addEventListener('submit', async (event) => {
    event.preventDefault()
    const newPassword = form.elements.newPassword.value
    if (newPassword.length < 8) { message.textContent = 'Use at least 8 characters.'; return }
    if (newPassword !== form.elements.confirm.value) { message.textContent = 'The passwords do not match.'; return }
    message.textContent = 'Saving...'
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ newPassword, token: form.elements.token.value }),
      })
      if (res.ok) {
        form.remove()
        message.textContent = 'Your password was changed. You can close this page and sign in to Poopal.'
      } else {
        message.textContent = 'This link is no longer valid. Ask for a new reset link in the app.'
      }
    } catch {
      message.textContent = 'Could not reach the server. Try again.'
    }
  })
`

function Page(props: { token: string | undefined; failed: boolean }) {
  const usable = props.token !== undefined && props.token !== '' && !props.failed
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Reset your Poopal password</title>
        <style dangerouslySetInnerHTML={{ __html: STYLE }} />
      </head>
      <body>
        <main>
          <h1>Reset your password</h1>
          {usable ? (
            <>
              <form id="reset-form">
                <input type="hidden" name="token" value={props.token} />
                <label for="newPassword">New password</label>
                <input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  autocomplete="new-password"
                  minlength={8}
                  required
                />
                <label for="confirm">Repeat the new password</label>
                <input
                  id="confirm"
                  name="confirm"
                  type="password"
                  autocomplete="new-password"
                  required
                />
                <button type="submit">Change password</button>
              </form>
              <p id="message" class="message" role="status"></p>
              <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
            </>
          ) : (
            <p role="alert">
              This link is no longer valid. Reset links work once and expire after an hour. Open
              Poopal, tap Forgot password, and ask for a new link.
            </p>
          )}
        </main>
      </body>
    </html>
  )
}

/** GET /reset-password: where the emailed link ends. Better Auth validates the token, then redirects here. */
export function resetPageRoutes() {
  return new Hono().get('/reset-password', (c) => {
    const token = c.req.query('token')
    const failed = c.req.query('error') !== undefined
    return c.html(<Page token={token} failed={failed} />)
  })
}
