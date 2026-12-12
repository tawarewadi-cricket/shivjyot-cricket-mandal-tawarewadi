
import './App.css'
import { useState, useEffect } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
  Navigate
} from 'react-router-dom'
import { initialTeams, initialMatches } from './teams'
import Register from './Register'
import Admin from './Admin'
import { supabase } from './supabaseClient'

function Home() {
  const [teams] = useState(initialTeams)
  const [registeredTeams, setRegisteredTeams] = useState([])
  const [loadingTeams, setLoadingTeams] = useState(true)
  const [teamError, setTeamError] = useState('')

  const navigate = useNavigate()
  const location = useLocation()

  const basePath = '/shivjyot-cricket-mandal-tawarewadi'

  const tabs = [
    { name: 'Live Score', path: basePath },
    { name: 'Schedule', path: `${basePath}/schedule` },
    { name: 'Teams', path: `${basePath}/teams` },
    { name: 'Points Table', path: `${basePath}/points-table` }
  ]

  const activeTab =
    tabs.find(tab => tab.path === location.pathname)?.name || 'Live Score'

  const getTeamName = (teamId) =>
    teams.find(team => team.id === teamId)?.name || 'Unknown Team'

  const nextMatch = initialMatches[0]

  useEffect(() => {
    const loadRegisteredTeams = async () => {
      setLoadingTeams(true)
      setTeamError('')

      const { data: teamData, error: teamFetchError } = await supabase
        .from('teams')
        .select('id, name, slug, owner_name')

      if (teamFetchError) {
        setTeamError(teamFetchError.message)
        setLoadingTeams(false)
        return
      }

      const { data: playerData, error: playerFetchError } = await supabase
        .from('players')
        .select('id, team_id, name, jersey_number, batting_order')
        .order('batting_order', { ascending: true })

      if (playerFetchError) {
        setTeamError(playerFetchError.message)
        setLoadingTeams(false)
        return
      }

      const finalTeams = teamData.map(team => ({
        ...team,
        players: playerData.filter(
          player => player.team_id === team.id
        )
      }))

      setRegisteredTeams(finalTeams)
      setLoadingTeams(false)
    }

    loadRegisteredTeams()
  }, [])

  return (
    <div className="app">
      <header className="header">
        <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
      </header>

      <nav className="main-navigation">
        {tabs.map(tab => (
          <button
            key={tab.name}
            className={activeTab === tab.name ? 'nav-button active' : 'nav-button'}
            onClick={() => navigate(tab.path)}
          >
            {tab.name === 'Live Score' && '🏏 '}
            {tab.name === 'Schedule' && '📅 '}
            {tab.name === 'Teams' && '👥 '}
            {tab.name === 'Points Table' && '🏆 '}
            {tab.name}
          </button>
        ))}
      </nav>

      <main className="container">

        {activeTab === 'Live Score' && (
          <>
            <section className="live-section">
              <div className="scoreboard-heading">
                <h2>🔴 Live Match</h2>
                <span className="overs-badge">10 OVERS</span>
              </div>

              <div className="match-card">
                <h3>
                  {getTeamName(nextMatch.team1Id)} vs {getTeamName(nextMatch.team2Id)}
                </h3>
                <p className="score">Waiting for Match</p>
                <p>Match Status: Upcoming</p>
                <p>{nextMatch.name} | Round {nextMatch.round}</p>
              </div>

              <div className="score-details">
                <h3>Batting Details</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Batter</th>
                      <th>Runs</th>
                      <th>Balls</th>
                      <th>4s</th>
                      <th>6s</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Not Started</td>
                      <td>-</td>
                      <td>-</td>
                      <td>-</td>
                      <td>-</td>
                    </tr>
                  </tbody>
                </table>

                <h3>Bowling Details</h3>
                <p className="detail-message">
                  Bowling details will appear when match starts.
                </p>

                <h3>Ball By Ball</h3>
                <p className="detail-message">
                  Ball-by-ball updates will appear here.
                </p>
              </div>
            </section>

            <section className="next-match">
              <h2>📅 Next Match</h2>
              <div className="match-card">
                <h3>
                  {getTeamName(nextMatch.team1Id)} vs {getTeamName(nextMatch.team2Id)}
                </h3>
                <p>{nextMatch.name} | Round {nextMatch.round}</p>
                <p>Upcoming Match</p>
              </div>
            </section>
          </>
        )}

        {activeTab === 'Schedule' && (
          <section className="next-match">
            <h2>📅 Tournament Schedule</h2>

            {[1, 2, 3].map(round => (
              <div className="round-section" key={round}>
                <h3 className="round-heading">ROUND {round}</h3>

                {initialMatches
                  .filter(match => match.round === round)
                  .map(match => (
                    <div className="schedule-card" key={match.id}>
                      <div className="schedule-match-info">
                        <span className="match-number">{match.name}</span>
                        <span className="match-status">{match.status}</span>
                      </div>

                      <div className="schedule-teams">
                        <span>{getTeamName(match.team1Id)}</span>
                        <strong>VS</strong>
                        <span>{getTeamName(match.team2Id)}</span>
                      </div>

                      <p className="match-overs">10 Overs Match</p>
                    </div>
                  ))}
              </div>
            ))}
          </section>
        )}

        {activeTab === 'Teams' && (
          <section className="teams-section">
            <h2>🏏 Tournament Teams</h2>

            {loadingTeams && <p className="teams-message">Loading teams...</p>}

            {teamError && (
              <p className="teams-error">
                Error loading teams: {teamError}
              </p>
            )}

            {!loadingTeams && !teamError && (
              <div className="teams-grid">
                {registeredTeams.map(team => (
                  <div className="team-card" key={team.id}>
                    <div className="team-card-heading">
                      <h3>{team.name}</h3>
                    </div>

                    <div className="team-card-details">
                      <p>
                        <strong>Team Owner:</strong>
                        <span>{team.owner_name || 'Not Registered'}</span>
                      </p>

                      <p>
                        <strong>Players Registered:</strong>
                        <span>{team.players.length}/16</span>
                      </p>

                      <h4>Registered Players</h4>

                      {team.players.length > 0 ? (
                        <div className="player-table-wrap">
                          <table className="players-table">
                            <thead>
                              <tr>
                                <th>Sr.</th>
                                <th>Player Name</th>
                                <th>Jersey No.</th>
                              </tr>
                            </thead>

                            <tbody>
                              {team.players.map((player, index) => (
                                <tr key={player.id}>
                                  <td>{index + 1}</td>
                                  <td className="player-name-cell">
                                    {player.name}
                                  </td>
                                  <td>{player.jersey_number || '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="no-players">
                          No players registered yet.
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'Points Table' && (
          <section className="points">
            <h2>🏆 Points Table</h2>

            <table>
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Played</th>
                  <th>Won</th>
                  <th>Lost</th>
                  <th>Points</th>
                </tr>
              </thead>

              <tbody>
                {teams.map(team => (
                  <tr key={team.id}>
                    <td>{team.name}</td>
                    <td>0</td>
                    <td>0</td>
                    <td>0</td>
                    <td>0</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>

      <footer className="footer">
        <h3>📞 Support & Contact</h3>

        <div className="contact-list">
          <a href="tel:+917057305097">
            Prashant Kagankar: +91 70573 05097
          </a>

          <a href="tel:+918879292858">
            Anil Bamne: +91 88792 92858
          </a>
        </div>

        <p>© 2026 Shivjyot Cricket Mandal - Tawarewadi</p>
      </footer>
    </div>
  )
}

function App() {
  const basePath = '/shivjyot-cricket-mandal-tawarewadi'

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to={basePath} replace />} />

        <Route path={basePath} element={<Home />} />
        <Route path={`${basePath}/schedule`} element={<Home />} />
        <Route path={`${basePath}/teams`} element={<Home />} />
        <Route path={`${basePath}/points-table`} element={<Home />} />

        <Route
          path={`${basePath}/admin`}
          element={<Admin />}
        />

        <Route
          path={`${basePath}/register/:teamSlug`}
          element={<Register />}
        />

        <Route path="*" element={<Navigate to={basePath} replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
