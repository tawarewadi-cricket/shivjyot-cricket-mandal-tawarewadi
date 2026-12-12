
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

  const [owner, setOwner] = useState(team?.owner || '')
  const [mobile, setMobile] = useState('')
  const [secretCode, setSecretCode] = useState('')

  const [existingPlayers, setExistingPlayers] = useState([])
  const [players, setPlayers] = useState([
    { id: 1, name: '', jerseyNumber: '' }
  ])

  const [editPlayers, setEditPlayers] = useState({})
  const [verified, setVerified] = useState(false)

  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')
  const [lockSeconds, setLockSeconds] = useState(0)

  const isRegistered = existingPlayers.length > 0
  const remainingSlots = MAX_PLAYERS - existingPlayers.length

  useEffect(() => {
    if (lockSeconds <= 0) return

    const timer = setInterval(() => {
      setLockSeconds(previous => Math.max(0, previous - 1))
    }, 1000)

    return () => clearInterval(timer)
  }, [lockSeconds > 0])

  async function loadPlayers() {
    const { data: teamData, error: teamError } = await supabase
      .from('teams')
      .select('id')
      .eq('slug', teamSlug)
      .maybeSingle()

    if (teamError) throw teamError
    if (!teamData) throw new Error('Team not found in database.')

    const { data: playerData, error: playerError } = await supabase
      .from('players')
      .select('id, name, jersey_number, batting_order')
      .eq('team_id', teamData.id)
      .order('batting_order', { ascending: true })

    if (playerError) throw playerError

    const savedPlayers = playerData || []

    setExistingPlayers(savedPlayers)

    setPlayers(
      savedPlayers.length < MAX_PLAYERS
        ? [{ id: Date.now(), name: '', jerseyNumber: '' }]
        : []
    )

    setEditPlayers({})
  }

  useEffect(() => {
    async function loadRegistration() {
      setInitialLoading(true)
      setError('')
      setVerified(false)

      try {
        await loadPlayers()
      } catch (err) {
        setError(err.message || 'Unable to load team registration.')
      } finally {
        setInitialLoading(false)
      }
    }

    if (teamSlug && team) {
      loadRegistration()
    } else {
      setInitialLoading(false)
    }
  }, [teamSlug])

  const updatePlayer = (id, field, value) => {
    setPlayers(previous =>
      previous.map(player =>
        player.id === id ? { ...player, [field]: value } : player
      )
    )
  }

  const addPlayer = () => {
    if (existingPlayers.length + players.length >= MAX_PLAYERS) return

    setPlayers(previous => [
      ...previous,
      { id: Date.now(), name: '', jerseyNumber: '' }
    ])
  }

  const removePlayer = id => {
    setPlayers(previous => previous.filter(player => player.id !== id))
  }

  const updateEditField = (id, field, value) => {
    setEditPlayers(previous => ({
      ...previous,
      [id]: {
        ...previous[id],
        [field]: value
      }
    }))
  }

  const verifyOwner = async () => {
    if (loading || lockSeconds > 0) return

    setError('')
    setSuccess('')

    if (!owner.trim()) {
      setError('Please enter team owner name.')
      return
    }

    const mobileDigits = mobile.replace(/\D/g, '')

    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      setError('Please enter a valid registered mobile number.')
      return
    }

    if (!/^[0-9]{4}$/.test(secretCode)) {
      setError('Secret code must contain exactly 4 digits.')
      return
    }

    setLoading(true)

    try {
      const { data, error: verifyError } = await supabase.rpc(
        'verify_team_owner_public',
        {
          p_team_slug: teamSlug,
          p_owner_name: owner.trim(),
          p_owner_mobile: mobileDigits,
          p_secret_code: secretCode
        }
      )

      if (verifyError) throw verifyError

      if (!data?.success) {
        setVerified(false)
        setError('Owner verification failed.')

        const retrySeconds = Number(data?.retry_after_seconds || 0)

        if (retrySeconds > 0) {
          setLockSeconds(retrySeconds)
        } else if (data?.message?.includes('wait 15 seconds')) {
          setLockSeconds(15)
        }

        return
      }

      setVerified(true)
      setSuccess('Owner verified successfully! You can now manage your team.')
    } catch (err) {
      setVerified(false)
      setError(err.message || 'Owner verification failed.')
    } finally {
      setLoading(false)
    }
  }

  const savePlayer = async player => {
    const edited = editPlayers[player.id]
    if (!edited) return

    const name = (edited.name ?? player.name).trim()
    const jersey = String(
      edited.jerseyNumber ?? player.jersey_number ?? ''
    ).trim()

    if (!name) {
      setError('Player name is required.')
      return
    }

    if (jersey && !/^[0-9]{1,3}$/.test(jersey)) {
      setError('Jersey number must contain 1 to 3 digits.')
      return
    }

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const { error: updateError } = await supabase.rpc(
        'manage_team_players_secure',
        {
          p_team_slug: teamSlug,
          p_owner_name: owner.trim(),
          p_owner_mobile: mobile.replace(/\D/g, ''),
          p_secret_code: secretCode,
          p_action: 'update',
          p_player_id: player.id,
          p_player_name: name,
          p_jersey_number: jersey || null
        }
      )

      if (updateError) throw updateError

      await loadPlayers()
      setSuccess(`${name} updated successfully.`)
    } catch (err) {
      setError(err.message || 'Unable to update player.')
    } finally {
      setLoading(false)
    }
  }

  const deletePlayer = async player => {
    if (existingPlayers.length <= 1) {
      setError('At least one player must remain registered.')
      return
    }

    if (!window.confirm(`Are you sure you want to delete ${player.name}?`)) {
      return
    }

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const { error: deleteError } = await supabase.rpc(
        'manage_team_players_secure',
        {
          p_team_slug: teamSlug,
          p_owner_name: owner.trim(),
          p_owner_mobile: mobile.replace(/\D/g, ''),
          p_secret_code: secretCode,
          p_action: 'delete',
          p_player_id: player.id
        }
      )

      if (deleteError) throw deleteError

      await loadPlayers()
      setSuccess(`${player.name} deleted successfully.`)
    } catch (err) {
      setError(err.message || 'Unable to delete player.')
    } finally {
      setLoading(false)
    }
  }

  const moveExistingPlayer = async (index, direction) => {
    const newIndex = index + direction

    if (newIndex < 0 || newIndex >= existingPlayers.length) return

    const currentPlayer = existingPlayers[index]
    const targetPlayer = existingPlayers[newIndex]

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const { error: reorderError } = await supabase.rpc(
        'manage_team_players_secure',
        {
          p_team_slug: teamSlug,
          p_owner_name: owner.trim(),
          p_owner_mobile: mobile.replace(/\D/g, ''),
          p_secret_code: secretCode,
          p_action: 'reorder',
          p_player_id: currentPlayer.id,
          p_new_batting_order:
            targetPlayer.batting_order ?? newIndex + 1
        }
      )

      if (reorderError) throw reorderError

      await loadPlayers()
      setSuccess('Batting order updated successfully.')
    } catch (err) {
      setError(err.message || 'Unable to change batting order.')
    } finally {
      setLoading(false)
    }
  }

  const submitRegistration = async event => {
    event.preventDefault()

    if (loading) return

    setError('')
    setSuccess('')

    if (!verified) {
      setError('Please verify owner details first.')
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

    const newJerseys = players
      .map(player => player.jerseyNumber.trim())
      .filter(Boolean)
      .map(normalizeJersey)

    if (new Set(newJerseys).size !== newJerseys.length) {
      setError('Duplicate jersey numbers are not allowed.')
      return
    }

    const existingJerseys = existingPlayers
      .map(player => player.jersey_number)
      .filter(value => value !== null && String(value).trim() !== '')
      .map(normalizeJersey)

    if (newJerseys.some(number => existingJerseys.includes(number))) {
      setError('This jersey number is already assigned.')
      return
    }

    const newNames = players.map(player =>
      player.name.trim().toLowerCase()
    )

    if (new Set(newNames).size !== newNames.length) {
      setError('Duplicate player names are not allowed.')
      return
    }

    const existingNames = existingPlayers.map(player =>
      player.name.trim().toLowerCase()
    )

    if (newNames.some(name => existingNames.includes(name))) {
      setError('This player is already registered.')
      return
    }

    setLoading(true)

    try {
      const { data, error: registrationError } = await supabase.rpc(
        'register_team_secure',
        {
          p_team_slug: teamSlug,
          p_owner_name: owner.trim(),
          p_owner_mobile: mobile.replace(/\D/g, ''),
          p_secret_code: secretCode,
          p_players: players.map(player => ({
            name: player.name.trim(),
            jerseyNumber: player.jerseyNumber.trim() || null
          }))
        }
      )

      if (registrationError) throw registrationError

      const addedCount = players.length
      await loadPlayers()

      setSuccess(`${addedCount} players saved successfully!`)
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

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

  return (
    <div className="register-page">
      <header className="header">
        <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
        <p>TEAM REGISTRATION & PLAYER MANAGEMENT</p>
      </header>

      <main className="container">
        <form className="teams-section" onSubmit={submitRegistration}>
          <h2>🏆 {team.name}</h2>
          <p>Register and manage your team players.</p>

          {success && (
            <p style={{ color: 'green', fontWeight: 'bold', marginBottom: 12 }}>
              {success}
            </p>
          )}

          {error && (
            <p style={{ color: 'red', fontWeight: 'bold', marginBottom: 12 }}>
              {error}
            </p>
          )}

          {lockSeconds > 0 && (
            <div
              style={{
                color: '#b45309',
                background: '#fff7ed',
                border: '1px solid #fed7aa',
                borderRadius: 8,
                padding: 14,
                marginBottom: 15,
                textAlign: 'center'
              }}
            >
              <strong style={{ display: 'block', marginBottom: 6 }}>
                Multiple attempts detected
              </strong>
              <span>Please wait before trying again.</span>
              <div
                style={{
                  fontSize: 30,
                  fontWeight: 'bold',
                  marginTop: 8
                }}
              >
                00:{String(lockSeconds).padStart(2, '0')}
              </div>
            </div>
          )}

          <h3 className="round-heading">Team Owner Verification</h3>

          <label>Team Owner Name</label>
          <input
            type="text"
            value={owner}
            onChange={e => setOwner(e.target.value)}
            placeholder="Enter registered owner name"
            required
            disabled={loading || verified}
          />

          <label>Registered Mobile Number</label>
          <input
            type="tel"
            inputMode="numeric"
            value={mobile}
            onChange={e =>
              setMobile(e.target.value.replace(/[^0-9]/g, '').slice(0, 15))
            }
            placeholder="Enter registered mobile number"
            required
            disabled={loading || verified}
          />

          <label>4-Digit Secret Code</label>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={secretCode}
            onChange={e =>
              setSecretCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
            }
            placeholder="Enter 4-digit secret code"
            required
            disabled={loading || verified}
          />

          {!verified && (
            <button
              type="button"
              className="admin-button"
              onClick={verifyOwner}
              disabled={loading || lockSeconds > 0}
            >
              {loading
                ? 'Verifying...'
                : lockSeconds > 0
                  ? `Wait ${lockSeconds} seconds`
                  : 'Verify Owner & Continue'}
            </button>
          )}

          {verified && (
            <p style={{ color: 'green', fontWeight: 'bold', marginTop: 12 }}>
              ✓ Owner verified successfully
            </p>
          )}

          {isRegistered && (
            <>
              <h3 className="round-heading">
                Manage Registered Players ({existingPlayers.length}/{MAX_PLAYERS})
              </h3>

              {existingPlayers.map((player, index) => {
                const edited = editPlayers[player.id] || {
                  name: player.name,
                  jerseyNumber: player.jersey_number ?? ''
                }

                return (
                  <div className="admin-player" key={player.id}>
                    <div className="register-player-fields">
                      <strong>Batting Position {index + 1}</strong>

                      {verified ? (
                        <>
                          <input
                            type="text"
                            value={edited.name}
                            onChange={e =>
                              updateEditField(player.id, 'name', e.target.value)
                            }
                            placeholder="Player name"
                            disabled={loading}
                          />

                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={3}
                            value={edited.jerseyNumber}
                            onChange={e =>
                              updateEditField(
                                player.id,
                                'jerseyNumber',
                                e.target.value.replace(/[^0-9]/g, '').slice(0, 3)
                              )
                            }
                            placeholder="Jersey number"
                            disabled={loading}
                          />
                        </>
                      ) : (
                        <>
                          <p>{player.name}</p>
                          <p>
                            Jersey Number: {player.jersey_number ?? 'Not assigned'}
                          </p>
                        </>
                      )}
                    </div>

                    {verified && (
                      <div className="player-actions">
                        <button
                          type="button"
                          onClick={() => moveExistingPlayer(index, -1)}
                          disabled={index === 0 || loading}
                        >
                          ↑
                        </button>

                        <button
                          type="button"
                          onClick={() => moveExistingPlayer(index, 1)}
                          disabled={index === existingPlayers.length - 1 || loading}
                        >
                          ↓
                        </button>

                        <button
                          type="button"
                          onClick={() => savePlayer(player)}
                          disabled={loading}
                        >
                          Save
                        </button>

                        <button
                          type="button"
                          onClick={() => deletePlayer(player)}
                          disabled={loading || existingPlayers.length <= 1}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}

          {verified && remainingSlots > 0 && (
            <>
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
                      onClick={() => removePlayer(player.id)}
                      disabled={players.length === 1 || loading}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}

              {existingPlayers.length + players.length < MAX_PLAYERS && (
                <button
                  type="button"
                  className="admin-button"
                  onClick={addPlayer}
                  disabled={loading}
                >
                  + Add Player
                </button>
              )}

              <button
                type="submit"
                className="admin-button register-submit"
                disabled={loading}
              >
                {loading
                  ? 'Saving...'
                  : isRegistered
                    ? 'Save New Players'
                    : 'Submit Team Registration'}
              </button>
            </>
          )}

          {remainingSlots <= 0 && (
            <p style={{ color: 'green', fontWeight: 'bold', marginTop: 15 }}>
              Maximum 16 players registered.
            </p>
          )}
        </form>
      </main>
    </div>
  )
}

export default Register
