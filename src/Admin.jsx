
import { useState } from 'react'
import { initialTeams } from './teams'
import './App.css'

function Admin() {
  const [teams, setTeams] = useState(initialTeams)
  const [selectedTeam, setSelectedTeam] = useState(1)
  const [playerName, setPlayerName] = useState('')
  const [jerseyNumber, setJerseyNumber] = useState('')

  const currentTeam = teams.find(
    team => team.id === Number(selectedTeam)
  )

  const updateTeam = (field, value) => {
    setTeams(previous =>
      previous.map(team =>
        team.id === Number(selectedTeam)
          ? { ...team, [field]: value }
          : team
      )
    )
  }

  const addPlayer = () => {
    if (!playerName.trim()) {
      alert('Please enter player name')
      return
    }

    if (currentTeam.players.length >= 16) {
      alert('Maximum 16 players allowed')
      return
    }

    const newPlayer = {
      id: Date.now(),
      name: playerName.trim(),
      jerseyNumber,
      battingPosition: currentTeam.players.length + 1
    }

    updateTeam('players', [...currentTeam.players, newPlayer])

    setPlayerName('')
    setJerseyNumber('')
  }

  const movePlayer = (index, direction) => {
    const players = [...currentTeam.players]
    const newIndex = index + direction

    if (newIndex < 0 || newIndex >= players.length) return

    ;[players[index], players[newIndex]] =
      [players[newIndex], players[index]]

    const updatedPlayers = players.map((player, i) => ({
      ...player,
      battingPosition: i + 1
    }))

    updateTeam('players', updatedPlayers)
  }

  const deletePlayer = (playerId) => {
    const updatedPlayers = currentTeam.players
      .filter(player => player.id !== playerId)
      .map((player, index) => ({
        ...player,
        battingPosition: index + 1
      }))

    updateTeam('players', updatedPlayers)
  }

  return (
    <div className="admin-page">

      <header className="header">
        <h1>🏏 SHIVJYOT CRICKET MANDAL</h1>
        <p>ADMIN PANEL</p>
      </header>

      <main className="container">

        <section className="teams-section">
          <h2>⚙️ Team Management</h2>

          <label>Select Team</label>
          <select
            value={selectedTeam}
            onChange={e => setSelectedTeam(Number(e.target.value))}
          >
            {teams.map(team => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>

          <label>Team Name</label>
          <input
            type="text"
            value={currentTeam.name}
            onChange={e => updateTeam('name', e.target.value)}
          />

          <label>Team Owner</label>
          <input
            type="text"
            value={currentTeam.owner}
            placeholder="Enter team owner name"
            onChange={e => updateTeam('owner', e.target.value)}
          />
        </section>

        <section className="teams-section">
          <h2>👥 Players Registration</h2>

          <p>
            Registered Players: {currentTeam.players.length} / 16
          </p>

          <label>Player Name</label>
          <input
            type="text"
            placeholder="Enter player name"
            value={playerName}
            onChange={e => setPlayerName(e.target.value)}
          />

          <label>Jersey Number</label>
          <input
            type="number"
            placeholder="Enter jersey number"
            value={jerseyNumber}
            onChange={e => setJerseyNumber(e.target.value)}
          />

          <button
            className="admin-button"
            onClick={addPlayer}
            disabled={currentTeam.players.length >= 16}
          >
            + Add Player
          </button>
        </section>

        <section className="teams-section">
          <h2>🏏 Batting Sequence</h2>
          <p>Change player order using the arrows.</p>

          {currentTeam.players.length === 0 ? (
            <p>No players registered yet.</p>
          ) : (
            currentTeam.players.map((player, index) => (
              <div className="admin-player" key={player.id}>
                <div>
                  <strong>{player.battingPosition}. {player.name}</strong>
                  <p>Jersey: {player.jerseyNumber || '-'}</p>
                </div>

                <div className="player-actions">
                  <button
                    onClick={() => movePlayer(index, -1)}
                    disabled={index === 0}
                  >
                    ↑
                  </button>

                  <button
                    onClick={() => movePlayer(index, 1)}
                    disabled={index === currentTeam.players.length - 1}
                  >
                    ↓
                  </button>

                  <button
                    onClick={() => deletePlayer(player.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

      </main>
    </div>
  )
}

export default Admin
