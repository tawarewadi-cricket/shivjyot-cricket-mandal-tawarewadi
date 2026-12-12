
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { initialTeams, MAX_PLAYERS } from './teams'
import { supabase } from './supabaseClient'
import './App.css'

function normalizeJersey(value) {
  const normalized = String(value ?? '').trim().replace(/^0+/, '')
  return normalized || '0'
}

function Register() {
  const { teamSlug } = useParams()

  const team = initialTeams.find(
    item => item.name.toLowerCase().replaceAll(' ', '-') === teamSlug
  )

  const [owner, setOwner] = useState('')
  const [registeredOwner, setRegisteredOwner] = useState('')
  const [mobile, setMobile] = useState('')
  const [existingPlayers, setExistingPlayers] = useState([])
  const [players, setPlayers] = useState([
    { id: 1, name: '', jerseyNumber: '' }
  ])

  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadRegistration() {
      setInitialLoading(true)
      setError('')

      try {
        const { data: teamData, error: teamError } = await supabase
          .from('teams')
          .select('id, owner_name')
          .eq('slug', teamSlug)
          .maybeSingle()

        if (teamError) throw teamError

        if (!teamData) {
          throw new Error('Team not found in database.')
        }

        const { data: playerData, error: playerError } = await supabase
          .from('players')
          .select('id, name, jersey_number, batting_order')
          .eq('team_id', teamData.id)
          .order('batting_order', { ascending: true })

        if (playerError) throw playerError

        const savedPlayers = playerData || []

        setExistingPlayers(savedPlayers)
        setRegisteredOwner(teamData.owner_name || '')

        if (teamData.owner_name) {
          setOwner(teamData.owner_name)
        }

        if (savedPlayers.length >= MAX_PLAYERS) {
          setPlayers([])
        }
      } catch (err) {
        setError(err.message || 'Unable to load team registration.')
      } finally {
        setInitialLoading(false)
      }
    }

    if (teamSlug) {
      loadRegistration()
    }
  }, [teamSlug])

  if (!team) {
    return (
      <main className="container">
        <h2>Team Not Found</h2>
        <p>Please check your registration link.</p>
      </main>
    )
  }

  if (initialLoading) {
    return (
      <main className="container">
        <p>Loading team registration...</p>
      </main>
    )
  }

  const remainingSlots = MAX_PLAYERS - existingPlayers.length
  const isRegistered = Boolean(registeredOwner)

  const updatePlayer = (id, field, value) => {
    setPlayers(previous =>
      previous.map(player =>
        player.id === id
          ? { ...player, [field]: value }
          : player
      )
    )
  }

  const addPlayer = () => {
    if (existingPlayers.length + players.length >= MAX_PLAYERS) return

    setPlayers(previous => [
      ...previous,
      {
        id: Date.now(),
        name: '',
        jerseyNumber: ''
      }
    ])
  }

  const removePlayer = (id) => {
    setPlayers(previous =>
      previous.filter(player => player.id !== id)
    )
  }

  const movePlayer = (index, direction) => {
    const updated = [...players]
    const newIndex = index + direction

    if (newIndex < 0 || newIndex >= updated.length) return

    ;[updated[index], updated[newIndex]] =
      [updated[newIndex], updated[index]]

    setPlayers(updated)
  }

  const submitRegistration = async (event) => {
    event.preventDefault()

    if (loading) return

    setError('')
    setSuccess('')

    if (!owner.trim() || !mobile.trim()) {
      setError('Please enter owner name and mobile number.')
      return
    }

    const mobileDigits = mobile.replace(/\D/g, '')

    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      setError('Please enter a valid mobile number.')
      return
    }

    if (players.length < 1) {
      setError('Please add at least one new player.')
      return
    }

    if (existingPlayers.length + players.length > MAX_PLAYERS) {
      setError(`Maximum ${MAX_PLAYERS} players allowed.`)
      return
    }

    if (players.some(player => !player.name.trim())) {
      setError('Please enter all new player names.')
      return
    }

    const invalidJersey = players.some(
      player =>
        player.jerseyNumber.trim() &&
        !/^[0-9]{1,3}$/.test(player.jerseyNumber.trim())
    )

    if (invalidJersey) {
      setError('Jersey number must contain 1 to 3 digits.')
      return
    }

    // Check duplicate jersey numbers in the new players
    const newJerseys = players
      .map(player => player.jerseyNumber.trim())
      .filter(Boolean)
      .map(normalizeJersey)

    if (new Set(newJerseys).size !== newJerseys.length) {
      setError('Duplicate jersey numbers are not allowed. 05 and 5 are same.')
      return
    }

    // Check jersey numbers against already registered players
    const existingJerseys = existingPlayers
      .map(player => player.jersey_number)
      .filter(value => value !== null && String(value).trim() !== '')
      .map(normalizeJersey)

    if (newJerseys.some(number => existingJerseys.includes(number))) {
      setError('This jersey number is already assigned to an existing player.')
      return
    }

    // Check duplicate player names
    const newNames = players.map(player => player.name.trim().toLowerCase())

    if (new Set(newNames).size !== newNames.length) {
      setError('Duplicate player names are not allowed.')
      return
    }

    const existingNames = existingPlayers.map(
      player => player.name.trim().toLowerCase()
    )

    if (newNames.some(name => existingNames.includes(name))) {
      setError('This player is already registered.')
      return
    }

    setLoading(true)

    try {
      const { data, error: registrationError } = await supabase.rpc(
        'register_team',
        {
          p_team_slug: teamSlug,
          p_owner_name: owner.trim(),
          p_owner_mobile: mobile,
          p_players: players.map(player => ({
            name: player.name.trim(),
            jerseyNumber: player.jerseyNumber.trim() || null
          }))
        }
      )

      if (registrationError) {
        throw registrationError
      }

      const { data: teamData, error: teamError } = await supabase
        .from('teams')
        .select('id')
        .eq('slug', teamSlug)
        .single()

      if (teamError) throw teamError

      const { data: playerData, error: playerError } = await supabase
        .from('players')
        .select('id, name, jersey_number, batting_order')
        .eq('team_id', teamData.id)
        .order('batting_order', { ascending: true })

      if (playerError) throw playerError

      setExistingPlayers(playerData || [])
      setRegisteredOwner(owner.trim())

      const totalPlayers = (playerData || []).length

      setPlayers(
        totalPlayers < MAX_PLAYERS
          ? [{ id: Date.now(), name: '', jerseyNumber: '' }]
          : []
      )

      setSuccess(
        `${data?.players_added || players.length} players saved successfully! Total registered: ${totalPlayers}/${MAX_PLAYERS}`
      )

    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="register-page">

      <header className="header">
        <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
        <p>TEAM REGISTRATION</p>
      </header>

      <main className="container">

        <form className="teams-section" onSubmit={submitRegistration}>

          <h2>🏆 {team.name}</h2>
          <p>Register your team players and batting sequence.</p>

          {success && (
            <p style={{ color: 'green', fontWeight: 'bold' }}>
              {success}
            </p>
          )}

          {error && (
            <p style={{ color: 'red', fontWeight: 'bold' }}>
              {error}
            </p>
          )}

          <h3 className="round-heading">Team Owner Details</h3>

          <label>Team Owner Name</label>
          <input
            type="text"
            value={owner}
            onChange={e => setOwner(e.target.value)}
            placeholder="Enter owner name"
            required
            disabled={isRegistered || loading}
          />

          <label>Mobile Number</label>
          <input
            type="tel"
            value={mobile}
            onChange={e => setMobile(e.target.value)}
            placeholder="Enter registered mobile number"
            required
            disabled={loading}
          />

          {isRegistered && (
            <>
              <h3 className="round-heading">
                Already Registered Players ({existingPlayers.length})
              </h3>

              {existingPlayers.map((player, index) => (
                <div className="admin-player" key={player.id}>
                  <div className="register-player-fields">
                    <strong>Batting Position {index + 1}</strong>
                    <p>{player.name}</p>
                    <p>
                      Jersey Number: {player.jersey_number ?? 'Not assigned'}
                    </p>
                  </div>
                </div>
              ))}
            </>
          )}

          <h3 className="round-heading">
            {isRegistered ? 'Add New Players' : 'Players Registration'}
            {' '}({existingPlayers.length + players.length}/{MAX_PLAYERS})
          </h3>

          {players.map((player, index) => (
            <div className="admin-player" key={player.id}>

              <div className="register-player-fields">

                <strong>
                  Batting Position {existingPlayers.length + index + 1}
                </strong>

                <input
                  type="text"
                  value={player.name}
                  onChange={e =>
                    updatePlayer(player.id, 'name', e.target.value)
                  }
                  placeholder="Player name"
                  required
                  disabled={loading}
                />

                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={player.jerseyNumber}
                  onChange={e =>
                    updatePlayer(
                      player.id,
                      'jerseyNumber',
                      e.target.value.replace(/[^0-9]/g, '').slice(0, 3)
                    )
                  }
                  placeholder="Jersey number"
                  disabled={loading}
                />

              </div>

              <div className="player-actions">

                <button
                  type="button"
                  onClick={() => movePlayer(index, -1)}
                  disabled={index === 0 || loading}
                >
                  ↑
                </button>

                <button
                  type="button"
                  onClick={() => movePlayer(index, 1)}
                  disabled={index === players.length - 1 || loading}
                >
                  ↓
                </button>

                <button
                  type="button"
                  onClick={() => removePlayer(player.id)}
                  disabled={players.length === 1 || loading}
                >
                  Delete
                </button>

              </div>
            </div>
          ))}

          {remainingSlots > players.length && (
            <button
              type="button"
              className="admin-button"
              onClick={addPlayer}
              disabled={loading}
            >
              + Add Player
            </button>
          )}

          {remainingSlots > 0 && (
            <button
              type="submit"
              className="admin-button register-submit"
              disabled={loading}
            >
              {loading
                ? 'Saving...'
                : isRegistered
                  ? 'Add Players'
                  : 'Submit Team Registration'}
            </button>
          )}

          {remainingSlots === 0 && (
            <p style={{ color: 'green', fontWeight: 'bold' }}>
              Maximum 16 players registered.
            </p>
          )}

        </form>
      </main>
    </div>
  )
}

export default Register
