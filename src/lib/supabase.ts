import { createClient } from '@supabase/supabase-js'
import { emitSessionExpired } from './session-expired-event'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials missing in environment variables.')
}

const customFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const response = await fetch(input, init)
  
  if (response.status === 401) {
    const urlStr = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url)
    if (!urlStr.includes('/auth/v1/')) {
      try {
        const { data, error } = await supabase.auth.refreshSession()
        if (error || !data.session) {
          emitSessionExpired()
        } else {
          const token = data.session.access_token
          const headers = new Headers(init?.headers)
          headers.set('Authorization', `Bearer ${token}`)
          headers.set('apikey', token)
          return fetch(input, { ...init, headers })
        }
      } catch (err) {
        console.error('Silent token refresh failed:', err)
        emitSessionExpired()
      }
    }
  }
  
  return response
}

export const supabase = createClient(
  supabaseUrl || '',
  supabaseAnonKey || '',
  {
    global: {
      fetch: customFetch
    }
  }
)
