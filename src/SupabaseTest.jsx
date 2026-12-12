
import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

function SupabaseTest() {
  const [status, setStatus] = useState('Checking Supabase connection...')

  useEffect(() => {
    async function checkConnection() {
      try {
        const { error } = await supabase.auth.getSession()

        if (error) {
          setStatus('Connection failed: ' + error.message)
        } else {
          setStatus('Supabase connected successfully!')
        }
      } catch (error) {
        setStatus('Connection failed: ' + error.message)
      }
    }

    checkConnection()
  }, [])

  return <p>{status}</p>
}

export default SupabaseTest

