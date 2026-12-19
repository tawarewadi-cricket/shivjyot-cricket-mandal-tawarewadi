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

const formatOvers = (balls) =>
  `${Math.floor(balls / 6)}.${balls % 6}`

const formatRunRate = (runs, balls) =>
  balls > 0 ? (runs / (balls / 6)).toFixed(2) : '0.00'

const getTotalRuns = (deliveries) =>
  deliveries.reduce(
    (total, ball) =>
      total + Number(ball.runs_scored || 0) + Number(ball.extra_runs || 0),
    0
  )

const getTotalWickets = (deliveries) =>
  deliveries.filter(ball => ball.is_wicket).length

const getLegalBalls = (deliveries) =>
  deliveries.filter(ball => ball.is_legal_ball).length

const getExtras = (deliveries) =>
  deliveries.reduce(
    (total, ball) => total + Number(ball.extra_runs || 0),
    0
  )

const getBallLabel = (ball) => {
  const runs = Number(ball.runs_scored || 0)
  const extras = Number(ball.extra_runs || 0)
  const type = (ball.extra_type || '').toLowerCase()

  if (ball.is_wicket) return 'W'
  if (['D1', 'D2', 'BD1', 'BD2'].includes(ball.commentary)) return ball.commentary
  if (type === 'wide') return extras > 1 ? `WD+${extras - 1}` : 'WD'
  if (type === 'no ball' || type === 'noball') return `NB+${runs + extras}`
  if (type === 'bye') return `B${extras}`
  if (type === 'leg bye') return `LB${extras}`
  if (runs === 0) return '•'
  return String(runs + extras)
}

/* ---------- Super Over + Scorecard helpers ---------- */

const isDoneStatus = (status) =>
  ['completed', 'complete', 'finished'].includes(
    String(status || '').toLowerCase()
  )

// Super over innings pehchanan:
// 1) innings.is_super_over = true  2) innings_type / type me "super over"
// 3) innings_number 2 se bada ho (3, 4 ...)
const isSuperOverInnings = (item) => {
  if (!item) return false
  if (item.is_super_over) return true

  const kind = String(item.innings_type || item.type || '')
    .toLowerCase()
    .replace(/[\s_-]/g, '')

  if (kind.includes('superover')) return true

  return Number(item.innings_number || 0) > 2
}

const sortInnings = (list) =>
  [...list].sort((a, b) => {
    const superDiff =
      Number(isSuperOverInnings(a)) - Number(isSuperOverInnings(b))
    if (superDiff) return superDiff

    const numberDiff =
      Number(a.innings_number || 0) - Number(b.innings_number || 0)
    if (numberDiff) return numberDiff

    return new Date(a.created_at || 0).getTime() -
      new Date(b.created_at || 0).getTime()
  })

const getInningsLabel = (item, list) => {
  if (isSuperOverInnings(item)) {
    const supers = list.filter(isSuperOverInnings)
    const index = supers.findIndex(i => i.id === item.id)
    const round = Math.floor(Math.max(index, 0) / 2) + 1

    return `Super Over${round > 1 ? ` ${round}` : ''} · ${
      index % 2 === 0 ? '1st' : '2nd'
    } Innings`
  }

  return Number(item.innings_number) === 1 ? '1st Innings' : '2nd Innings'
}

const buildInningsCard = (inn, allDeliveries, battingOrders, players) => {
  const balls = allDeliveries
    .filter(ball => ball.innings_id === inn.id)
    .sort((a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    )

  const batStats = new Map()
  const bowlStats = new Map()
  const overMap = new Map()
  const fallOfWickets = []
  const extrasBreakdown = { wd: 0, nb: 0, b: 0, lb: 0 }

  const ensureBatter = (id) => {
    if (!batStats.has(id)) {
      batStats.set(id, {
        playerId: id,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        wicketType: '',
        outBowlerId: null
      })
    }
    return batStats.get(id)
  }

  const ensureBowler = (id) => {
    if (!bowlStats.has(id)) {
      bowlStats.set(id, {
        playerId: id,
        balls: 0,
        runs: 0,
        wickets: 0,
        maidens: 0
      })
    }
    return bowlStats.get(id)
  }

  let legal = 0
  let runningTotal = 0
  let wicketNo = 0

  balls.forEach(ball => {
    const runs = Number(ball.runs_scored || 0)
    const extraRuns = Number(ball.extra_runs || 0)
    const extraType = String(ball.extra_type || '').toLowerCase()
    const wicketType = String(ball.wicket_type || '').toLowerCase()
    const overIndex = Math.floor(legal / 6)

    runningTotal += runs + extraRuns

    if (extraType === 'wide') extrasBreakdown.wd += extraRuns
    else if (extraType === 'no ball' || extraType === 'noball') extrasBreakdown.nb += extraRuns
    else if (extraType === 'bye') extrasBreakdown.b += extraRuns
    else if (extraType === 'leg bye') extrasBreakdown.lb += extraRuns

    if (ball.striker_id) {
      const row = ensureBatter(ball.striker_id)
      row.runs += runs
      if (extraType !== 'wide') row.balls += 1
      if (runs === 4) row.fours += 1
      if (runs === 6) row.sixes += 1
    }

    if (ball.non_striker_id) ensureBatter(ball.non_striker_id)

    if (ball.bowler_id) {
      const bowler = ensureBowler(ball.bowler_id)

      if (ball.is_legal_ball) bowler.balls += 1

      const conceded = runs + (['bye', 'leg bye'].includes(extraType) ? 0 : extraRuns)
      bowler.runs += conceded

      const key = `${ball.bowler_id}__${overIndex}`
      if (!overMap.has(key)) overMap.set(key, { bowlerId: ball.bowler_id, legal: 0, runs: 0 })
      const over = overMap.get(key)
      over.runs += conceded
      if (ball.is_legal_ball) over.legal += 1

      if (ball.is_wicket && !['run out', 'retired out', 'retired'].includes(wicketType)) {
        bowler.wickets += 1
      }
    }

    if (ball.is_legal_ball) legal += 1

    if (ball.is_wicket) {
      const outId = ball.dismissed_player_id || ball.striker_id
      if (outId) {
        const outRow = ensureBatter(outId)
        outRow.out = true
        outRow.wicketType = ball.wicket_type || 'Out'
        outRow.outBowlerId =
          ['run out', 'retired out', 'retired'].includes(wicketType)
            ? null
            : ball.bowler_id || null

        wicketNo += 1
        fallOfWickets.push({
          no: wicketNo,
          runs: runningTotal,
          playerId: outId,
          over: formatOvers(legal)
        })
      }
    }
  })

  overMap.forEach(over => {
    if (over.legal === 6 && over.runs === 0) {
      ensureBowler(over.bowlerId).maidens += 1
    }
  })

  const orderedIds = battingOrders
    .filter(item => item.innings_id === inn.id)
    .sort((a, b) => a.batting_position - b.batting_position)
    .map(item => item.player_id)

  batStats.forEach((_, id) => {
    if (!orderedIds.includes(id)) orderedIds.push(id)
  })

  const batting = orderedIds.filter(id => batStats.has(id)).map(id => batStats.get(id))

  const didNotBat = players
    .filter(p => p.team_id === inn.batting_team_id && !batStats.has(p.id))
    .map(p => p.name)

  return {
    batting,
    bowling: [...bowlStats.values()],
    fallOfWickets,
    didNotBat,
    extrasBreakdown,
    totalRuns: getTotalRuns(balls),
    totalWickets: getTotalWickets(balls),
    legalBalls: getLegalBalls(balls),
    extras: getExtras(balls)
  }
}

const formatDismissal = (row, getPlayerName, inningsDone) => {
  if (!row.out) return inningsDone ? 'not out' : 'batting'

  const type = String(row.wicketType || 'out').toLowerCase()
  const bowler = row.outBowlerId ? getPlayerName(row.outBowlerId) : ''

  if (!bowler) return row.wicketType || 'out'
  if (type.includes('lbw')) return `lbw b ${bowler}`
  if (type.includes('stump')) return `st b ${bowler}`
  if (type.includes('caught')) return `caught b ${bowler}`
  if (type.includes('bowled')) return `b ${bowler}`

  return `${row.wicketType} b ${bowler}`
}

function Scorecard({
  match,
  matchInnings,
  deliveries,
  battingOrders,
  players,
  getTeamName,
  getPlayerName,
  resultText,
  isCompleted,
  onBack
}) {
  const [activeId, setActiveId] = useState(matchInnings[0]?.id || null)

  const current =
    matchInnings.find(item => item.id === activeId) || matchInnings[0] || null

  const card = current
    ? buildInningsCard(current, deliveries, battingOrders, players)
    : null

  const inningsDone = current ? isDoneStatus(current.status) : false

  const extrasParts = card
    ? [
        card.extrasBreakdown.wd ? `wd ${card.extrasBreakdown.wd}` : '',
        card.extrasBreakdown.nb ? `nb ${card.extrasBreakdown.nb}` : '',
        card.extrasBreakdown.b ? `b ${card.extrasBreakdown.b}` : '',
        card.extrasBreakdown.lb ? `lb ${card.extrasBreakdown.lb}` : ''
      ].filter(Boolean)
    : []

  return (
    <section className="public-section-card" style={{ marginTop: 0 }}>
      <button type="button" className="sc-back" onClick={onBack}>
        ← Back to Schedule
      </button>

      <h2 style={{ margin: '12px 0 4px' }}>
        {getTeamName(match.team1_id)} vs {getTeamName(match.team2_id)}
      </h2>

      <p style={{ margin: '0 0 8px', color: '#64748b', fontSize: 13, fontWeight: 700 }}>
        Match {match.match_number} |{' '}
        {match.round_number ? `Round ${match.round_number}` : 'Tournament Match'}
      </p>

      {isCompleted && resultText && (
        <p style={{ margin: '0 0 6px', color: '#166534', fontWeight: 800 }}>
          🏆 {resultText}
        </p>
      )}

      {matchInnings.length === 0 && (
        <div className="public-empty">Scorecard not available for this match yet.</div>
      )}

      {matchInnings.length > 0 && (
        <div className="sc-tabs">
          {matchInnings.map(item => {
            const inningsBalls = deliveries.filter(b => b.innings_id === item.id)

            return (
              <button
                type="button"
                key={item.id}
                className={`sc-tab ${current?.id === item.id ? 'active' : ''}`}
                onClick={() => setActiveId(item.id)}
              >
                {getInningsLabel(item, matchInnings)}
                <small>
                  {getTeamName(item.batting_team_id)} ·{' '}
                  {getTotalRuns(inningsBalls)}/{getTotalWickets(inningsBalls)} (
                  {formatOvers(getLegalBalls(inningsBalls))})
                </small>
              </button>
            )
          })}
        </div>
      )}

      {current && card && (
        <>
          <h3 style={{ margin: '4px 0 10px' }}>
            🏏 {getTeamName(current.batting_team_id)} — Batting
          </h3>

          <div className="public-table-wrap">
            <table className="public-table" style={{ minWidth: 430 }}>
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>R</th>
                  <th>B</th>
                  <th>4s</th>
                  <th>6s</th>
                  <th>SR</th>
                </tr>
              </thead>
              <tbody>
                {card.batting.map(row => (
                  <tr key={row.playerId}>
                    <td>
                      <span className="public-player-name">{getPlayerName(row.playerId)}</span>
                      <span className="public-player-sub">
                        {formatDismissal(row, getPlayerName, inningsDone)}
                      </span>
                    </td>
                    <td><strong>{row.runs}</strong></td>
                    <td>{row.balls}</td>
                    <td>{row.fours}</td>
                    <td>{row.sixes}</td>
                    <td>{row.balls > 0 ? ((row.runs / row.balls) * 100).toFixed(2) : '0.00'}</td>
                  </tr>
                ))}

                {card.batting.length === 0 && (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center' }}>No batting data yet.</td>
                  </tr>
                )}

                <tr>
                  <td>
                    <strong>Extras</strong>
                    {extrasParts.length > 0 && (
                      <span className="public-player-sub">{extrasParts.join(', ')}</span>
                    )}
                  </td>
                  <td colSpan="5" style={{ textAlign: 'right' }}>
                    <strong>{card.extras}</strong>
                  </td>
                </tr>

                <tr style={{ background: '#f1f5f9' }}>
                  <td><strong>Total</strong></td>
                  <td colSpan="5" style={{ textAlign: 'right' }}>
                    <strong>
                      {card.totalRuns}/{card.totalWickets} ({formatOvers(card.legalBalls)} ov)
                    </strong>
                    {' · '}RR {formatRunRate(card.totalRuns, card.legalBalls)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {card.didNotBat.length > 0 && (
            <p style={{ fontSize: 12, color: '#475569', margin: '10px 0 0' }}>
              <strong>Did not bat:</strong> {card.didNotBat.join(', ')}
            </p>
          )}

          {card.fallOfWickets.length > 0 && (
            <p style={{ fontSize: 12, color: '#475569', margin: '8px 0 0', lineHeight: 1.6 }}>
              <strong>Fall of wickets:</strong>{' '}
              {card.fallOfWickets
                .map(f => `${f.runs}-${f.no} (${getPlayerName(f.playerId)}, ${f.over} ov)`)
                .join(', ')}
            </p>
          )}

          <h3 style={{ margin: '22px 0 10px' }}>
            🔴 {getTeamName(
              current.batting_team_id === match.team1_id ? match.team2_id : match.team1_id
            )} — Bowling
          </h3>

          <div className="public-table-wrap">
            <table className="public-table" style={{ minWidth: 430 }}>
              <thead>
                <tr>
                  <th>Bowler</th>
                  <th>O</th>
                  <th>M</th>
                  <th>R</th>
                  <th>W</th>
                  <th>Econ</th>
                </tr>
              </thead>
              <tbody>
                {card.bowling.map(row => (
                  <tr key={row.playerId}>
                    <td className="public-player-name">{getPlayerName(row.playerId)}</td>
                    <td>{formatOvers(row.balls)}</td>
                    <td>{row.maidens}</td>
                    <td>{row.runs}</td>
                    <td><strong>{row.wickets}</strong></td>
                    <td>{row.balls > 0 ? ((row.runs * 6) / row.balls).toFixed(2) : '0.00'}</td>
                  </tr>
                ))}

                {card.bowling.length === 0 && (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center' }}>No bowling data yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

/* ---------- SUPER OVER (alag tables: super_over_rounds / innings / deliveries) ---------- */

function SuperOverInnings({ inn, deliveries, players, getTeamName, getPlayerName }) {
  const balls = deliveries
    .filter(ball => ball.innings_id === inn.id)
    .sort((a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    )

  const runs = getTotalRuns(balls)
  const wickets = getTotalWickets(balls)
  const legal = getLegalBalls(balls)
  const extrasTotal = getExtras(balls)
  const live = String(inn.status || '').toLowerCase() === 'live'
  const card = buildInningsCard(inn, deliveries, [], players)

  const target = Number(inn.target_runs || 0)
  const needed = Math.max(0, target - runs)
  const ballsLeft = Math.max(0, 6 - legal)

  const batters = [
    { id: inn.current_striker_id, isStriker: true },
    { id: inn.current_non_striker_id, isStriker: false }
  ].filter(item => item.id)

  const currentBowler = inn.current_bowler_id
    ? card.bowling.find(row => row.playerId === inn.current_bowler_id) ||
      { playerId: inn.current_bowler_id, balls: 0, runs: 0, wickets: 0 }
    : null

  const inningsLabel = inn.innings_number === 1 ? '1st Innings' : '2nd Innings'

  return (
    <div style={{ marginTop: 14 }}>
      {live ? (
        <div style={{
          background: 'linear-gradient(145deg, #15324f, #1f4d73)',
          color: '#ffffff', borderRadius: 12, padding: '14px 14px 12px',
          boxShadow: '0 4px 12px rgba(15, 35, 55, 0.15)'
        }}>
          <div style={{
            display: 'flex', justifyContent: 'space-between',
            alignItems: 'flex-start', gap: 12, paddingBottom: 12,
            borderBottom: '1px solid rgba(203, 213, 225, 0.22)'
          }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <span style={{
                display: 'inline-block', padding: '4px 12px', borderRadius: 20,
                fontSize: 10, fontWeight: 900, background: '#fef3c7', color: '#92400e'
              }}>
                ⚡ SUPER OVER LIVE
              </span>
              <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8, overflowWrap: 'anywhere' }}>
                {getTeamName(inn.batting_team_id)}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#bfdbfe', marginTop: 3 }}>
                {inningsLabel}
              </div>
              {target > 0 && (
                <div style={{ fontSize: 12, fontWeight: 700, color: '#bfdbfe', marginTop: 3 }}>
                  Target: {target}
                </div>
              )}
            </div>

            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 36, lineHeight: 1.1, fontWeight: 800 }}>
                {runs}/{wickets}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#dbeafe', marginTop: 3 }}>
                ({formatOvers(legal)}/1 ov)
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#bfdbfe', marginTop: 4 }}>
                Extras: {extrasTotal} | RR: {formatRunRate(runs, legal)}
              </div>
            </div>
          </div>

          {batters.length > 0 && (
            <div style={{ width: '100%', maxWidth: 420, margin: '12px auto 0' }}>
              <div style={{
                display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 70px 56px',
                gap: 10, padding: '0 11px 4px', color: '#94a3b8',
                fontSize: 11, fontWeight: 700, letterSpacing: 0.5
              }}>
                <span>BATTER</span>
                <span style={{ textAlign: 'right' }}>R (B)</span>
                <span style={{ textAlign: 'right' }}>SR</span>
              </div>

              {batters.map((batter, index) => {
                const row = card.batting.find(item => item.playerId === batter.id)
                const r = row?.runs || 0
                const b = row?.balls || 0

                return (
                  <div key={batter.id} style={{
                    display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 70px 56px',
                    alignItems: 'center', gap: 10, padding: '10px 11px',
                    marginBottom: index === 0 ? 5 : 0, borderRadius: 8,
                    background: batter.isStriker ? 'rgba(134, 239, 172, 0.18)' : 'transparent',
                    border: batter.isStriker ? '1px solid rgba(134, 239, 172, 0.55)' : '1px solid transparent'
                  }}>
                    <div style={{
                      minWidth: 0, display: 'flex', alignItems: 'center', gap: 7,
                      color: batter.isStriker ? '#86efac' : '#f1f5f9',
                      fontSize: 15, fontWeight: batter.isStriker ? 800 : 600,
                      overflowWrap: 'anywhere'
                    }}>
                      <span>{getPlayerName(batter.id)}</span>
                      {batter.isStriker && <span style={{ fontSize: 16 }}>🏏</span>}
                    </div>
                    <strong style={{
                      textAlign: 'right', whiteSpace: 'nowrap', fontSize: 16,
                      color: batter.isStriker ? '#86efac' : '#e2e8f0',
                      fontVariantNumeric: 'tabular-nums'
                    }}>
                      {r} ({b})
                    </strong>
                    <span style={{
                      textAlign: 'right', fontSize: 13, fontWeight: 700,
                      color: batter.isStriker ? '#86efac' : '#cbd5e1',
                      fontVariantNumeric: 'tabular-nums'
                    }}>
                      {b > 0 ? ((r / b) * 100).toFixed(1) : '0.0'}
                    </span>
                  </div>
                )
              })}
            </div>
          )}

          {(currentBowler || target > 0) && (
            <div style={{
              marginTop: 10, paddingTop: 10,
              borderTop: '1px solid rgba(203, 213, 225, 0.22)',
              textAlign: 'center', color: '#cbd5e1', fontSize: 14, lineHeight: 1.6
            }}>
              {currentBowler && (
                <div>
                  Bowler:{' '}
                  <strong style={{ color: '#ffffff', fontSize: 15 }}>
                    {getPlayerName(currentBowler.playerId)}
                  </strong>{' '}
                  <strong style={{ color: '#86efac', fontSize: 15, whiteSpace: 'nowrap' }}>
                    {currentBowler.runs}-{currentBowler.wickets} ({formatOvers(currentBowler.balls)})
                  </strong>
                </div>
              )}

              {inn.innings_number === 2 && target > 0 && (
                <div style={{ marginTop: 4, color: '#86efac', fontSize: 15, fontWeight: 800 }}>
                  {needed > 0
                    ? `${needed} ${needed === 1 ? 'run' : 'runs'} needed in ${ballsLeft} ${ballsLeft === 1 ? 'ball' : 'balls'}`
                    : 'TARGET ACHIEVED!'}
                </div>
              )}
            </div>
          )}

          <div style={{
            marginTop: 12, paddingTop: 12,
            borderTop: '1px solid rgba(203, 213, 225, 0.22)'
          }}>
            <div style={{ fontSize: 12, fontWeight: 900, marginBottom: 10 }}>
              SUPER OVER BALLS
            </div>

            <div className="public-ball-list">
              {balls.map((ball, index) => (
                <div
                  key={ball.id || index}
                  className={`public-ball ${
                    ball.is_wicket
                      ? 'wicket'
                      : ball.extra_type
                        ? 'extra'
                        : (Number(ball.runs_scored) === 4 || Number(ball.runs_scored) === 6)
                          ? 'boundary'
                          : ''
                  }`}
                  title={ball.commentary || ''}
                >
                  {getBallLabel(ball)}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="public-batter-row" style={{
          padding: '12px 14px', background: '#ffffff',
          border: '1px solid #fde68a', borderRadius: 10
        }}>
          <div>
            <strong>{getTeamName(inn.batting_team_id)}</strong>
            <span style={{ display: 'block', fontSize: 11, marginTop: 2 }}>
              Super Over · {inningsLabel}
            </span>
          </div>
          <strong style={{ whiteSpace: 'nowrap' }}>
            {runs}/{wickets} <span>({formatOvers(legal)}/1 ov)</span>
          </strong>
        </div>
      )}

      {balls.length > 0 && (
        <>
          <div className="public-table-wrap" style={{ marginTop: 10 }}>
            <table className="public-table" style={{ minWidth: 430 }}>
              <thead>
                <tr>
                  <th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th>
                </tr>
              </thead>
              <tbody>
                {card.batting.map(row => (
                  <tr key={row.playerId}>
                    <td>
                      <span className="public-player-name">{getPlayerName(row.playerId)}</span>
                      <span className="public-player-sub">
                        {formatDismissal(row, getPlayerName, !live)}
                      </span>
                    </td>
                    <td><strong>{row.runs}</strong></td>
                    <td>{row.balls}</td>
                    <td>{row.fours}</td>
                    <td>{row.sixes}</td>
                    <td>{row.balls > 0 ? ((row.runs / row.balls) * 100).toFixed(2) : '0.00'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="public-table-wrap" style={{ marginTop: 10 }}>
            <table className="public-table" style={{ minWidth: 430 }}>
              <thead>
                <tr>
                  <th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th>
                </tr>
              </thead>
              <tbody>
                {card.bowling.map(row => (
                  <tr key={row.playerId}>
                    <td className="public-player-name">{getPlayerName(row.playerId)}</td>
                    <td>{formatOvers(row.balls)}</td>
                    <td>{row.maidens}</td>
                    <td>{row.runs}</td>
                    <td><strong>{row.wickets}</strong></td>
                    <td>{row.balls > 0 ? ((row.runs * 6) / row.balls).toFixed(2) : '0.00'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function SuperOverSection({
  rounds, innings, deliveries, matchId, players, getTeamName, getPlayerName
}) {
  const matchRounds = rounds
    .filter(round => round.match_id === matchId)
    .sort((a, b) => Number(a.round_number || 0) - Number(b.round_number || 0))

  if (matchRounds.length === 0) return null

  return (
    <section className="public-section-card" style={{
      marginTop: 0, marginBottom: 22, background: '#fffbeb', borderColor: '#f59e0b'
    }}>
      <h3 style={{ margin: 0, color: '#92400e' }}>⚡ SUPER OVER</h3>
      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#78350f' }}>
        1 over | 2 wickets = all out
      </p>

      {matchRounds.map(round => {
        const roundInnings = innings
          .filter(item => item.round_id === round.id)
          .sort((a, b) => Number(a.innings_number) - Number(b.innings_number))

        const status = String(round.status || '').toLowerCase()

        return (
          <div key={round.id} style={{ marginTop: 14 }}>
            {matchRounds.length > 1 && (
              <div style={{ fontWeight: 900, color: '#92400e', fontSize: 13 }}>
                Super Over - Round {round.round_number}
              </div>
            )}

            {round.winner_team_id && (
              <p style={{ margin: '6px 0 0', fontWeight: 800, color: '#166534' }}>
                🏆 {getTeamName(round.winner_team_id)} won the Super Over
              </p>
            )}

            {status === 'tied' && !round.winner_team_id && (
              <p style={{ margin: '6px 0 0', fontWeight: 800, color: '#92400e' }}>
                Super Over Tied
              </p>
            )}

            {roundInnings.length === 0 && (
              <div className="public-empty" style={{ marginTop: 10 }}>
                Super Over will start shortly...
              </div>
            )}

            {roundInnings.map(inn => (
              <SuperOverInnings
                key={inn.id}
                inn={inn}
                deliveries={deliveries}
                players={players}
                getTeamName={getTeamName}
                getPlayerName={getPlayerName}
              />
            ))}
          </div>
        )
      })}
    </section>
  )
}


function Home() {
  const [teams, setTeams] = useState(initialTeams)
  const [registeredTeams, setRegisteredTeams] = useState([])
  const [loadingTeams, setLoadingTeams] = useState(true)
  const [teamError, setTeamError] = useState('')

  const [matches, setMatches] = useState([])
  const [innings, setInnings] = useState([])
  const [deliveries, setDeliveries] = useState([])
  const [players, setPlayers] = useState([])
  const [battingOrders, setBattingOrders] = useState([])
  const [matchResults, setMatchResults] = useState([])
  const [pointsData, setPointsData] = useState([])
  const [playerAwards, setPlayerAwards] = useState([])
  const [soRounds, setSoRounds] = useState([])
  const [soInnings, setSoInnings] = useState([])
  const [soDeliveries, setSoDeliveries] = useState([])

  const [loadingLive, setLoadingLive] = useState(true)
  const [liveError, setLiveError] = useState('')
  const [loadingPoints, setLoadingPoints] = useState(true)
  const [pointsError, setPointsError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [scorecardMatchId, setScorecardMatchId] = useState(null)

  const navigate = useNavigate()
  const location = useLocation()

  const basePath = '/shivjyot-cricket-mandal-tawarewadi'

  const tabs = [
    { name: 'Live Score', path: basePath },
    { name: 'Schedule', path: `${basePath}/schedule` },
    { name: 'Teams', path: `${basePath}/teams` },
    { name: 'Points Table', path: `${basePath}/points-table` },
    { name: 'Player Stats', path: `${basePath}/player-stats` }
  ]

  const activeTab =
    tabs.find(tab => tab.path === location.pathname)?.name || 'Live Score'

  const getTeamName = (teamId) =>
    teams.find(team => team.id === teamId)?.name ||
    initialTeams.find(team => team.id === teamId)?.name ||
    'TBD'

  const getPlayerName = (playerId) =>
    players.find(player => player.id === playerId)?.name || 'Unknown Player'

  useEffect(() => {
    let isMounted = true

    const loadTournamentData = async () => {
      const [
        teamResponse,
        playerResponse,
        matchResponse,
        inningsResponse,
        deliveryResponse,
        orderResponse,
        resultResponse,
        pointsResponse,
        awardsResponse,
        soRoundsResponse,
        soInningsResponse,
        soDeliveriesResponse
      ] = await Promise.all([
        supabase.from('teams').select('*'),
        supabase.from('players').select('*').order('batting_order'),
        supabase.from('matches').select('*').order('match_number'),
        supabase.from('innings').select('*').order('innings_number'),
        supabase.from('deliveries').select('*').order('created_at'),
        supabase.from('innings_batting_order').select('*').order('batting_position'),
        supabase.from('match_results').select('*'),
        supabase.from('points_table').select('*'),
        supabase.from('player_awards').select('*'),
        supabase.from('super_over_rounds').select('*').order('round_number'),
        supabase.from('super_over_innings').select('*').order('innings_number'),
        supabase.from('super_over_deliveries').select('*').order('created_at')
      ])

      if (!isMounted) return

      const liveErrors = []

      if (teamResponse.error) {
        console.error('Teams loading error:', teamResponse.error)
        setTeamError(teamResponse.error.message || 'Unable to load teams.')
        setLoadingTeams(false)
      } else {
        const teamData = teamResponse.data || []
        setTeams(teamData)

        if (!playerResponse.error) {
          const playerData = playerResponse.data || []
          setPlayers(playerData)

          setRegisteredTeams(
            teamData.map(team => ({
              ...team,
              players: playerData.filter(player => player.team_id === team.id)
            }))
          )

          setTeamError('')
        }

        setLoadingTeams(false)
      }

      if (playerResponse.error) {
        console.error('Players loading error:', playerResponse.error)
        setTeamError(playerResponse.error.message || 'Unable to load players.')
        setLoadingTeams(false)
      }

      if (matchResponse.error) {
        console.error('Matches loading error:', matchResponse.error)
        liveErrors.push(`Matches: ${matchResponse.error.message}`)
      } else {
        setMatches(matchResponse.data || [])
      }

      if (inningsResponse.error) {
        console.error('Innings loading error:', inningsResponse.error)
        liveErrors.push(`Innings: ${inningsResponse.error.message}`)
      } else {
        setInnings(inningsResponse.data || [])
      }

      if (deliveryResponse.error) {
        console.error('Deliveries loading error:', deliveryResponse.error)
        liveErrors.push(`Deliveries: ${deliveryResponse.error.message}`)
      } else {
        setDeliveries(deliveryResponse.data || [])
      }

      if (orderResponse.error) {
        console.error('Batting order loading error:', orderResponse.error)
        liveErrors.push(`Batting order: ${orderResponse.error.message}`)
      } else {
        setBattingOrders(orderResponse.data || [])
      }

      if (resultResponse.error) {
        console.error('Match results loading error:', resultResponse.error)
        liveErrors.push(`Match results: ${resultResponse.error.message}`)
      } else {
        setMatchResults(resultResponse.data || [])
      }

      if (!awardsResponse.error) setPlayerAwards(awardsResponse.data || [])

      if (soRoundsResponse.error) console.error('Super Over rounds error:', soRoundsResponse.error)
      else setSoRounds(soRoundsResponse.data || [])

      if (soInningsResponse.error) console.error('Super Over innings error:', soInningsResponse.error)
      else setSoInnings(soInningsResponse.data || [])

      if (soDeliveriesResponse.error) console.error('Super Over deliveries error:', soDeliveriesResponse.error)
      else setSoDeliveries(soDeliveriesResponse.data || [])

      if (pointsResponse.error) {
        console.error('Points table loading error:', pointsResponse.error)
        setPointsError(pointsResponse.error.message || 'Unable to load points table.')
      } else {
        setPointsData(pointsResponse.data || [])
        setPointsError('')
      }

      setLiveError(
        liveErrors.length > 0
          ? `Some match data could not be loaded: ${liveErrors.join(' | ')}`
          : ''
      )

      setLastUpdated(new Date())
      setLoadingLive(false)
      setLoadingPoints(false)
    }

    loadTournamentData()

    const interval = setInterval(loadTournamentData, 4000)

    return () => {
      isMounted = false
      clearInterval(interval)
    }
  }, [])

  const activeInnings = innings
    .filter(item => !isDoneStatus(item.status))
    .sort((a, b) => {
      const aTime = new Date(a.created_at).getTime()
      const bTime = new Date(b.created_at).getTime()
      return bTime - aTime
    })[0]

  const liveMatch = activeInnings
    ? matches.find(match => match.id === activeInnings.match_id)
    : matches.find(match =>
        ['live', 'in_progress', 'ongoing', 'started'].includes(
          (match.status || '').toLowerCase()
        )
      )

  const nextDatabaseMatch = matches.find(match => {
    return !isDoneStatus(match.status) &&
      !innings.some(item =>
        item.match_id === match.id && !isDoneStatus(item.status)
      )
  })

  const completedMatches = matches
    .filter(match => {
      const hasResult = matchResults.some(result => result.match_id === match.id)
      return hasResult || isDoneStatus(match.status)
    })
    .sort((a, b) => {
      const resultA = matchResults.find(result => result.match_id === a.id)
      const resultB = matchResults.find(result => result.match_id === b.id)

      const dateA = new Date(resultA?.completed_at || a.created_at || 0).getTime()
      const dateB = new Date(resultB?.completed_at || b.created_at || 0).getTime()

      if (dateB !== dateA) return dateB - dateA

      return Number(b.match_number || 0) - Number(a.match_number || 0)
    })

  // Super Over live ho to wahi match Live Score pe dikhao
  const soLiveInnings = soInnings
    .filter(item => String(item.status || '').toLowerCase() === 'live')
    .sort((a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )[0] || null

  const soLiveRound = soLiveInnings
    ? soRounds.find(round => round.id === soLiveInnings.round_id)
    : null

  const soLiveMatch = soLiveRound
    ? matches.find(match => match.id === soLiveRound.match_id)
    : null

  const selectedMatch =
    soLiveMatch ||
    liveMatch ||
    completedMatches[0] ||
    nextDatabaseMatch ||
    matches[matches.length - 1] ||
    null

  const getMatchInnings = (matchId) =>
    sortInnings(innings.filter(item => item.match_id === matchId))

  const selectedMatchInnings = selectedMatch
    ? getMatchInnings(selectedMatch.id)
    : []

  const selectedInnings =
    selectedMatchInnings.find(item => item.id === activeInnings?.id) ||
    selectedMatchInnings[selectedMatchInnings.length - 1] ||
    null

  const selectedInningsIsSuper = isSuperOverInnings(selectedInnings)
  const superOverLiveHere = Boolean(soLiveMatch) && soLiveMatch.id === selectedMatch?.id

  const inningsDeliveries = selectedInnings
    ? deliveries
        .filter(ball => ball.innings_id === selectedInnings.id)
        .sort((a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
    : []

  const totalRuns = getTotalRuns(inningsDeliveries)
  const totalWickets = getTotalWickets(inningsDeliveries)
  const legalBalls = getLegalBalls(inningsDeliveries)
  const extras = getExtras(inningsDeliveries)

  const totalOvers = selectedInningsIsSuper
    ? (Number(selectedInnings?.total_overs) || 1)
    : (selectedMatch?.total_overs || 10)
  const totalAvailableBalls = totalOvers * 6
  const ballsRemaining = Math.max(0, totalAvailableBalls - legalBalls)

  // Target: admin ne target_runs save kiya ho to wahi, warna pichhli innings ke score + 1
  const sameKindInnings = selectedMatchInnings.filter(
    item => isSuperOverInnings(item) === selectedInningsIsSuper
  )
  const positionInKind = sameKindInnings.findIndex(
    item => item.id === selectedInnings?.id
  )
  const previousInnings =
    positionInKind % 2 === 1 ? sameKindInnings[positionInKind - 1] : null
  const fallbackTarget = previousInnings
    ? getTotalRuns(deliveries.filter(ball => ball.innings_id === previousInnings.id)) + 1
    : 0

  const target = Number(selectedInnings?.target_runs || 0) || fallbackTarget
  const runsNeeded = Math.max(0, target - totalRuns)

  const buildResultText = (match) => {
    const result = matchResults.find(item => item.match_id === match.id)

    if (!result) return ''

    if (result.is_tied && !result.winner_team_id) return 'Match Tied'

    const winnerName = getTeamName(result.winner_team_id)
    const description = (result.result_description || '').trim()

    if (description) {
      if (
        description.toLowerCase().includes(winnerName.toLowerCase()) &&
        winnerName !== 'TBD'
      ) {
        return description
      }

      if (/^won by/i.test(description)) {
        return `${winnerName} ${description}`
      }

      if (/^\d+\s*(runs?|wickets?)/i.test(description)) {
        return `${winnerName} Won by ${description}`
      }

      if (/won by/i.test(description)) {
        return `${winnerName} ${description}`
      }
    }

    const matchInningsList = getMatchInnings(match.id)

    const summarize = (inningsItem) => {
      const inningsBalls = deliveries.filter(
        ball => ball.innings_id === inningsItem.id
      )

      return {
        teamId: inningsItem.batting_team_id,
        inningsNumber: Number(inningsItem.innings_number || 0),
        runs: getTotalRuns(inningsBalls),
        wickets: getTotalWickets(inningsBalls)
      }
    }

    const superInnings = matchInningsList.filter(isSuperOverInnings).map(summarize)

    // Super Over se jeeta hua match
    if (superInnings.length > 0 && result.winner_team_id) {
      const winnerSuper = [...superInnings]
        .reverse()
        .find(item => item.teamId === result.winner_team_id)
      const loserSuper = [...superInnings]
        .reverse()
        .find(item => item.teamId !== result.winner_team_id)

      if (winnerSuper && loserSuper) {
        return `${winnerName} Won the Super Over (${winnerSuper.runs}/${winnerSuper.wickets} vs ${loserSuper.runs}/${loserSuper.wickets})`
      }

      return `${winnerName} Won the Super Over`
    }

    const resultInnings = matchInningsList
      .filter(item => !isSuperOverInnings(item))
      .map(summarize)

    const winnerInnings = resultInnings.find(
      item => item.teamId === result.winner_team_id
    )

    const loserInnings = resultInnings.find(
      item => item.teamId !== result.winner_team_id
    )

    if (winnerInnings && loserInnings) {
      if (winnerInnings.inningsNumber < loserInnings.inningsNumber) {
        const runMargin = winnerInnings.runs - loserInnings.runs

        if (runMargin > 0) {
          return `${winnerName} Won by ${runMargin} Runs`
        }
      } else {
        const wicketsRemaining = Math.max(0, 10 - winnerInnings.wickets)

        return `${winnerName} Won by ${wicketsRemaining} Wickets`
      }
    }

    return description
      ? `${winnerName} ${description}`
      : `${winnerName} Won`
  }

  const matchResult = selectedMatch
    ? matchResults.find(result => result.match_id === selectedMatch.id)
    : null

  const matchResultText = selectedMatch ? buildResultText(selectedMatch) : ''

  // Super over chal raha ho aur final winner abhi decide nahi hua (tie result save hai)
  // to match "completed" nahi, "live" dikhana hai.
  const superOverRunning =
    selectedInningsIsSuper &&
    !isDoneStatus(selectedInnings?.status) &&
    !matchResult?.winner_team_id

  const isMatchCompleted =
    (Boolean(matchResult) || isDoneStatus(selectedMatch?.status)) &&
    !superOverRunning

  // Sirf un matches ke awards dikhao jinka result/completed status abhi bhi maujood hai.
  // Admin reset ke baad purane awards (player_awards table me bache hue) hide ho jayenge.
  const completedMatchIds = new Set(
    matches
      .filter(match =>
        matchResults.some(result => result.match_id === match.id) ||
        isDoneStatus(match.status)
      )
      .map(match => match.id)
  )
  const matchAwards = playerAwards.filter(a =>
    a.award_type === 'Man of the Match' && completedMatchIds.has(a.match_id)
  )
  const manOfTheMatchAward = selectedMatch
    ? matchAwards.find(a => a.match_id === selectedMatch.id)
    : null
  const manOfTheSeriesAward = completedMatchIds.size > 0
    ? playerAwards.find(a => a.award_type === 'Man of the Series')
    : null

  // Super Over ke runs/wickets career stats me count nahi hote (cricket rule)
  const superInningsIds = new Set(
    innings.filter(isSuperOverInnings).map(item => item.id)
  )
  const statDeliveries = deliveries.filter(
    d => !superInningsIds.has(d.innings_id)
  )

  const overallPlayerStats = players.map(player => {
    const playerDeliveries = statDeliveries.filter(d =>
      d.striker_id === player.id || d.bowler_id === player.id || d.dismissed_player_id === player.id
    )
    const runs = statDeliveries.filter(d => d.striker_id === player.id)
      .reduce((sum, d) => sum + Number(d.runs_scored || 0), 0)
    const wickets = statDeliveries.filter(d => d.bowler_id === player.id && d.is_wicket &&
      !['run out', 'retired out'].includes(String(d.wicket_type || '').toLowerCase())).length
    const matchIds = new Set(playerDeliveries.map(d => innings.find(i => i.id === d.innings_id)?.match_id).filter(Boolean))
    const ballsFaced = statDeliveries.filter(d => d.striker_id === player.id && String(d.extra_type || '').toLowerCase() !== 'wide').length
    const bowledBalls = statDeliveries.filter(d => d.bowler_id === player.id && d.is_legal_ball).length
    const conceded = statDeliveries.filter(d => d.bowler_id === player.id).reduce((sum, d) =>
      sum + Number(d.runs_scored || 0) + (['bye', 'leg bye'].includes(String(d.extra_type || '').toLowerCase()) ? 0 : Number(d.extra_runs || 0)), 0)
    return { ...player, matchesPlayed: matchIds.size, runs, wickets, ballsFaced,
      strikeRate: ballsFaced ? (runs * 100 / ballsFaced).toFixed(2) : '0.00',
      oversBowled: `${Math.floor(bowledBalls / 6)}.${bowledBalls % 6}`,
      economy: bowledBalls ? (conceded * 6 / bowledBalls).toFixed(2) : '0.00' }
  }).sort((x, y) => y.runs - x.runs || y.wickets - x.wickets)

  const isLive = Boolean(selectedInnings) && !isMatchCompleted
  const nextMatch = initialMatches[0]

  const battingStats = (() => {
    if (!selectedInnings) return []

    const stats = {}

    inningsDeliveries.forEach(ball => {
      const playerId = ball.striker_id
      if (!playerId) return

      if (!stats[playerId]) {
        stats[playerId] = {
          playerId,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          out: false,
          wicketType: ''
        }
      }

      const row = stats[playerId]

      row.runs += Number(ball.runs_scored || 0)

      if ((ball.extra_type || '').toLowerCase() !== 'wide') {
        row.balls += 1
      }

      if (Number(ball.runs_scored) === 4) row.fours += 1
      if (Number(ball.runs_scored) === 6) row.sixes += 1

      if (ball.is_wicket) {
        const outId = ball.dismissed_player_id || playerId

        if (!stats[outId]) {
          stats[outId] = {
            playerId: outId,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            out: false,
            wicketType: ''
          }
        }

        stats[outId].out = true
        stats[outId].wicketType = ball.wicket_type || 'Out'
      }
    })

    const order = battingOrders
      .filter(item => item.innings_id === selectedInnings.id)
      .sort((a, b) => a.batting_position - b.batting_position)

    const orderedIds = order.map(item => item.player_id)

    Object.keys(stats).forEach(id => {
      if (!orderedIds.includes(id)) orderedIds.push(id)
    })

    return orderedIds.filter(id => stats[id]).map(id => stats[id])
  })()

  const bowlingStats = (() => {
    const stats = {}

    inningsDeliveries.forEach(ball => {
      const playerId = ball.bowler_id
      if (!playerId) return

      if (!stats[playerId]) {
        stats[playerId] = {
          playerId,
          balls: 0,
          runs: 0,
          wickets: 0
        }
      }

      const row = stats[playerId]
      const extraType = (ball.extra_type || '').toLowerCase()

      if (ball.is_legal_ball) row.balls += 1

      if (!['bye', 'leg bye'].includes(extraType)) {
        row.runs +=
          Number(ball.runs_scored || 0) +
          Number(ball.extra_runs || 0)
      }

      if (
        ball.is_wicket &&
        !['run out', 'retired out'].includes(
          (ball.wicket_type || '').toLowerCase()
        )
      ) {
        row.wickets += 1
      }
    })

    return Object.values(stats)
  })()

  const ballHistory = (() => {
    let legalCount = 0

    return inningsDeliveries.map(ball => {
      const overNumber = Math.floor(legalCount / 6) + 1
      const ballNumber = (legalCount % 6) + 1

      if (ball.is_legal_ball) legalCount += 1

      return {
        ...ball,
        overNumber,
        ballNumber,
        label: getBallLabel(ball)
      }
    })
  })()

  const sortedPoints = [...pointsData].sort((a, b) => {
    const pointsDifference =
      Number(b.points || 0) - Number(a.points || 0)

    if (pointsDifference !== 0) return pointsDifference

    return Number(b.net_run_rate || 0) - Number(a.net_run_rate || 0)
  })

  const leagueMatches = matches.filter(match =>
    Number(match.round_number || 1) >= 1 &&
    Number(match.round_number || 1) <= 3
  )

  const isLeagueMatchCompleted = (match) => {
    const status = (match.status || '').toLowerCase()
    const hasResult = matchResults.some(result => result.match_id === match.id)

    return hasResult ||
      ['completed', 'complete', 'finished', 'abandoned'].includes(status)
  }

  const completedLeagueMatches =
    leagueMatches.filter(isLeagueMatchCompleted).length

  const allLeagueMatchesCompleted =
    leagueMatches.length > 0 &&
    completedLeagueMatches === leagueMatches.length

  const playoffTeams = sortedPoints.slice(0, 3)

  const playoffsReady =
    allLeagueMatchesCompleted && playoffTeams.length === 3

  const scorecardMatch = scorecardMatchId
    ? matches.find(match => match.id === scorecardMatchId)
    : null

  return (
    <div className="app">
      <style>{`
        .playoff-section {
          margin-top: 30px;
          padding: 24px 16px;
          background: linear-gradient(145deg, #ffffff, #f1f5f9);
          border: 1px solid #cbd5e1;
          border-radius: 18px;
          color: #172033;
          box-shadow: 0 8px 25px rgba(15, 23, 42, 0.10);
        }

        .playoff-section h2 {
          display: block;
          text-align: center;
          margin: 0 0 10px;
          padding: 18px 10px;
          font-size: 24px !important;
          font-weight: 900 !important;
          letter-spacing: 1.5px;
          color: #ffffff !important;
          background: linear-gradient(120deg, #0f172a, #1e3a5f, #0f172a);
          border-radius: 12px;
          text-shadow: 0 2px 5px rgba(0,0,0,0.35);
          box-shadow: 0 5px 14px rgba(15, 23, 42, 0.22);
          border-bottom: 4px solid #f59e0b;
        }

        .playoff-subtitle {
          text-align: center;
          color: #475569 !important;
          font-size: 13px;
          font-weight: 700;
          margin: 12px 0 22px;
          letter-spacing: 0.4px;
        }

        .playoff-scroll {
          width: 100%;
          overflow-x: auto;
          padding: 12px 4px 20px;
        }

        .playoff-chart {
          position: relative;
          width: 920px;
          height: 520px;
          margin: 0 auto;
        }

        .playoff-svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          overflow: visible;
          pointer-events: none;
          z-index: 1;
        }

        .playoff-column-title {
          position: absolute;
          top: 5px;
          width: 190px;
          text-align: center;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: 1.2px;
          color: #1e293b;
          padding-bottom: 7px;
          border-bottom: 3px solid #f59e0b;
        }

        .playoff-rank-title { left: 25px; }
        .playoff-semi-title { left: 365px; }
        .playoff-final-title { left: 700px; }

        .playoff-node {
          position: absolute;
          width: 190px;
          min-height: 64px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          padding: 11px;
          background: #ffffff;
          border: 2px solid #cbd5e1;
          border-radius: 12px;
          text-align: center;
          z-index: 2;
          box-shadow: 0 5px 12px rgba(15, 23, 42, 0.10);
        }

        .playoff-node strong {
          font-size: 14px;
          font-weight: 900;
          color: #172033;
        }

        .playoff-node small {
          display: block;
          margin-top: 5px;
          font-size: 11px;
          font-weight: 700;
          color: #475569;
        }

        .playoff-rank1 {
          left: 25px;
          top: 130px;
          border-color: #16a34a;
          background: linear-gradient(135deg, #f0fdf4, #dcfce7);
        }

        .playoff-rank2 {
          left: 25px;
          top: 265px;
          border-color: #2563eb;
          background: linear-gradient(135deg, #eff6ff, #dbeafe);
        }

        .playoff-rank3 {
          left: 25px;
          top: 400px;
          border-color: #2563eb;
          background: linear-gradient(135deg, #eff6ff, #dbeafe);
        }

        .playoff-semi {
          left: 365px;
          top: 275px;
          width: 200px;
          min-height: 130px;
          border: 2px solid #d97706;
          background: linear-gradient(145deg, #fffbeb, #fef3c7);
          gap: 8px;
        }

        .playoff-semi .playoff-match-label {
          font-size: 14px;
          font-weight: 900;
          color: #92400e;
          margin-bottom: 3px;
          letter-spacing: 0.7px;
        }

        .playoff-match-team {
          width: 100%;
          box-sizing: border-box;
          padding: 8px;
          background: #ffffff;
          border: 1px solid #d6d3d1;
          border-radius: 7px;
          font-size: 13px;
          font-weight: 800;
          color: #1e293b;
          box-shadow: 0 2px 5px rgba(0,0,0,0.05);
        }

        .playoff-final {
          left: 700px;
          top: 220px;
          width: 195px;
          min-height: 145px;
          border: 2px solid #16a34a;
          background: linear-gradient(145deg, #f0fdf4, #bbf7d0);
          gap: 9px;
          box-shadow: 0 7px 18px rgba(22, 163, 74, 0.16);
        }

        .playoff-final .playoff-match-label {
          font-size: 16px;
          font-weight: 900;
          color: #166534;
          letter-spacing: 0.5px;
        }

        .playoff-vs {
          font-size: 11px;
          font-weight: 900;
          color: #64748b;
        }

        .playoff-arrow-line {
          fill: none;
          stroke: #2563eb;
          stroke-width: 3.5;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .playoff-arrow-direct,
        .playoff-arrow-winner {
          stroke: #16a34a;
          stroke-width: 3.8;
        }

        .playoff-legend {
          text-align: center;
          color: #475569 !important;
          font-size: 12px;
          font-weight: 600;
          margin-top: 12px;
          line-height: 1.7;
        }

        .playoff-waiting {
          margin-bottom: 18px;
          padding: 18px 16px;
          text-align: center;
          background: #fffbeb;
          border: 1px solid #fcd34d;
          border-radius: 12px;
          color: #92400e;
          font-weight: 700;
          line-height: 1.7;
        }

        .public-live-card {
          overflow: hidden;
          border-radius: 17px;
          background: #fff;
          border: 1px solid #dbe3ed;
          box-shadow: 0 7px 22px rgba(15, 23, 42, .08);
          margin-bottom: 22px;
        }

        .public-live-top {
          padding: 17px;
          color: #fff;
          background: linear-gradient(120deg, #101d36, #1e3a5f);
        }

        .public-live-top h3 {
          margin: 0 0 7px;
          color: #fff;
          font-size: 18px;
        }

        .public-live-top p {
          margin: 0;
          color: #dbeafe;
          font-size: 13px;
        }

        .public-live-score {
          padding: 22px 15px;
          text-align: center;
          background: #f8fafc;
        }

        .public-score-number {
          font-size: clamp(34px, 7vw, 48px);
          font-weight: 900;
          color: #10213d;
          line-height: 1.2;
        }

        .public-overs {
          margin-top: 5px;
          color: #64748b;
          font-weight: 700;
          font-size: 14px;
        }

        .public-score-info {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 9px;
          padding: 13px;
          background: #fff;
        }

        .public-score-stat {
          padding: 11px 5px;
          text-align: center;
          background: #f1f5f9;
          border-radius: 10px;
        }

        .public-score-stat strong {
          display: block;
          color: #172033;
          font-size: 17px;
        }

        .public-score-stat span {
          color: #64748b;
          font-size: 11px;
          font-weight: 700;
        }

        .public-target {
          padding: 13px;
          text-align: center;
          background: #eff6ff;
          color: #1e40af;
          font-weight: 800;
          font-size: 14px;
        }

        .public-status {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 900;
          background: #dcfce7;
          color: #166534;
        }

        .public-status.upcoming {
          background: #fef3c7;
          color: #92400e;
        }

        .public-status.completed {
          background: #dbeafe;
          color: #1e40af;
        }

        .public-section-card {
          margin-top: 18px;
          padding: 15px;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          background: #fff;
          box-shadow: 0 4px 14px rgba(15, 23, 42, .05);
        }

        .public-section-card h3 {
          margin: 0 0 13px;
          color: #172033;
          font-size: 17px;
        }

        .public-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .public-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 390px;
          font-size: 13px;
        }

        .public-table th {
          padding: 10px 8px;
          background: #eff3f8;
          color: #334155;
          text-align: center;
          white-space: nowrap;
        }

        .public-table td {
          padding: 10px 8px;
          border-bottom: 1px solid #e2e8f0;
          text-align: center;
          color: #334155;
          white-space: nowrap;
        }

        .public-table td:first-child,
        .public-table th:first-child {
          text-align: left;
        }

        .public-player-name {
          font-weight: 800;
          color: #172033 !important;
        }

        .public-player-sub {
          display: block;
          margin-top: 3px;
          color: #64748b;
          font-size: 10px;
        }

        .public-batter-row {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 10px;
          padding: 11px 0;
          border-bottom: 1px solid #e2e8f0;
          font-size: 13px;
        }

        .public-batter-row:last-child {
          border-bottom: 0;
        }

        .public-batter-row strong {
          color: #172033;
        }

        .public-batter-row span {
          color: #64748b;
        }

        .public-ball-over {
          padding: 12px 0;
          border-bottom: 1px solid #e2e8f0;
          min-width: 0;
        }

        .public-ball-over:last-child {
          border-bottom: 0;
        }

        .public-ball-over-title {
          margin-bottom: 9px;
          font-size: 12px;
          font-weight: 900;
          color: #475569;
        }

        .public-ball-list {
          display: flex !important;
          flex-direction: row !important;
          flex-wrap: nowrap !important;
          align-items: center;
          justify-content: flex-start;
          gap: 8px;
          width: 100%;
          max-width: 100%;
          overflow-x: auto;
          overflow-y: hidden;
          padding: 3px 2px 9px;
          box-sizing: border-box;
          white-space: nowrap;
          -webkit-overflow-scrolling: touch;
        }

        .public-ball {
          display: inline-flex !important;
          flex: 0 0 36px !important;
          align-items: center;
          justify-content: center;
          width: 36px;
          min-width: 36px;
          height: 36px;
          box-sizing: border-box;
          padding: 0 5px;
          border-radius: 50%;
          background: #e2e8f0;
          color: #1e293b;
          font-size: 12px;
          font-weight: 900;
          white-space: nowrap;
        }

        .public-ball.wicket {
          background: #fee2e2;
          color: #b91c1c;
        }

        .public-ball.boundary {
          background: #dcfce7;
          color: #166534;
        }

        .public-ball.extra {
          background: #fef3c7;
          color: #92400e;
        }

        .public-result {
          margin: 14px 0 2px;
          padding: 12px 10px;
          border-radius: 10px;
          background: rgba(15, 35, 55, 0.42);
          border: 1px solid rgba(134, 239, 172, 0.55);
          text-align: center;
          color: #ffffff;
        }

        .public-result h3 {
          margin: 0 0 5px;
          color: #86efac;
          font-size: 14px;
        }

        .public-result p {
          margin: 0;
          color: #ffffff;
          font-weight: 800;
          font-size: 16px;
        }

        .public-refresh-note {
          margin-top: 12px;
          text-align: center;
          color: #94a3b8;
          font-size: 11px;
        }

        .public-empty {
          padding: 22px 12px;
          text-align: center;
          color: #64748b;
          background: #f8fafc;
          border-radius: 10px;
          font-size: 13px;
        }

        .schedule-card.clickable {
          cursor: pointer;
          transition: transform .15s ease, box-shadow .15s ease;
        }

        .schedule-card.clickable:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(15, 23, 42, .14);
        }

        .scorecard-link {
          margin: 8px 0 0;
          text-align: center;
          color: #2563eb;
          font-size: 12px;
          font-weight: 800;
        }

        .sc-back {
          padding: 8px 14px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          background: #f8fafc;
          color: #1e293b;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
        }

        .sc-tabs {
          display: flex;
          gap: 8px;
          margin: 14px 0 18px;
          overflow-x: auto;
          padding-bottom: 4px;
        }

        .sc-tab {
          flex: 1 0 auto;
          min-width: 150px;
          padding: 10px 12px;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          background: #ffffff;
          color: #1e293b;
          font-size: 12px;
          font-weight: 900;
          text-align: left;
          cursor: pointer;
        }

        .sc-tab small {
          display: block;
          margin-top: 4px;
          font-size: 11px;
          font-weight: 700;
          opacity: .85;
        }

        .sc-tab.active {
          background: #10243a;
          border-color: #10243a;
          color: #ffffff;
        }

        @media (max-width: 600px) {
          .playoff-section {
            padding: 16px 10px;
            border-radius: 14px;
          }

          .playoff-section h2 {
            font-size: 19px !important;
            padding: 15px 8px;
            letter-spacing: 1px;
          }

          .playoff-subtitle {
            font-size: 12px;
          }

          .public-section-card {
            padding: 12px 9px;
          }

          .public-score-info {
            gap: 6px;
            padding: 9px;
          }

          .public-score-stat {
            padding: 9px 3px;
          }

          .public-score-stat strong {
            font-size: 15px;
          }
        }
      `}</style>

      <header className="header">
        <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
      </header>

      <nav className="main-navigation">
        {tabs.map(tab => (
          <button
            key={tab.name}
            className={activeTab === tab.name ? 'nav-button active' : 'nav-button'}
            onClick={() => {
              setScorecardMatchId(null)
              navigate(tab.path)
            }}
          >
            {tab.name === 'Live Score' && '🏏 '}
            {tab.name === 'Schedule' && '📅 '}
            {tab.name === 'Teams' && '👥 '}
            {tab.name === 'Points Table' && '🏆 '}
            {tab.name === 'Player Stats' && '📊 '}
            {tab.name}
          </button>
        ))}
      </nav>

      <main className="container">
        {activeTab === 'Live Score' && (
          <>
            <section className="live-section">
              <div className="scoreboard-heading">
                <h2>🔴 Live Match Centre</h2>
                <span className="overs-badge">
                  {(selectedInningsIsSuper || superOverLiveHere)
                    ? 'SUPER OVER'
                    : `${selectedMatch?.total_overs || 10} OVERS`}
                </span>
              </div>

              {loadingLive && (
                <div className="public-empty">Loading live match data...</div>
              )}

              {liveError && (
                <div className="teams-error">{liveError}</div>
              )}

              {!loadingLive && !selectedMatch && (
                <div className="public-empty">
                  No match available yet. Match details will appear here when the tournament begins.
                </div>
              )}

              {!loadingLive && selectedMatch && (
                <>
                  <SuperOverSection
                    rounds={soRounds}
                    innings={soInnings}
                    deliveries={soDeliveries}
                    matchId={selectedMatch.id}
                    players={players}
                    getTeamName={getTeamName}
                    getPlayerName={getPlayerName}
                  />

                  <div className="public-live-card">
                    <div className="public-live-top">
                      <h3>
                        {getTeamName(selectedMatch.team1_id)} vs {getTeamName(selectedMatch.team2_id)}
                      </h3>
                      <p>
                        Match {selectedMatch.match_number} | {selectedMatch.round_number ? `Round ${selectedMatch.round_number}` : 'Tournament Match'}
                      </p>
                    </div>

                    {selectedInnings ? (
                      <>
                        {(() => {
                          const lastBall = inningsDeliveries[inningsDeliveries.length - 1]
                          const outIds = battingStats.filter(s => s.out).map(s => s.playerId)

                          const inningsIsLive =
                            (selectedInnings.status || '').toLowerCase() === 'live'
                          const hasSavedPlayers = inningsIsLive && Boolean(
                            selectedInnings.current_striker_id ||
                            selectedInnings.current_non_striker_id ||
                            selectedInnings.current_bowler_id
                          )

                          let strikerId = ''
                          let nonStrikerId = ''
                          let currentBowlerId = ''

                          if (hasSavedPlayers) {
                            strikerId = selectedInnings.current_striker_id || ''
                            nonStrikerId = selectedInnings.current_non_striker_id || ''
                            currentBowlerId = selectedInnings.current_bowler_id || ''
                          } else if (lastBall) {
                            strikerId = lastBall.striker_id || ''
                            nonStrikerId = lastBall.non_striker_id || ''
                            currentBowlerId = lastBall.bowler_id || ''

                            const isOverEnd =
                              lastBall.is_legal_ball && legalBalls > 0 && legalBalls % 6 === 0

                            if (lastBall.is_wicket) {
                              const orderedIds = (() => {
                                const rows = battingOrders
                                  .filter(item => item.innings_id === selectedInnings.id)
                                  .sort((a, b) => a.batting_position - b.batting_position)

                                if (rows.length) return rows.map(item => item.player_id)

                                return players
                                  .filter(p => p.team_id === selectedInnings.batting_team_id)
                                  .map(p => p.id)
                              })()

                              const dismissedId = lastBall.dismissed_player_id || lastBall.striker_id
                              const survivorId = dismissedId === lastBall.striker_id
                                ? lastBall.non_striker_id
                                : lastBall.striker_id
                              const dismissedIndex = orderedIds.indexOf(dismissedId)
                              const candidates = dismissedIndex >= 0
                                ? [
                                    ...orderedIds.slice(dismissedIndex + 1),
                                    ...orderedIds.slice(0, dismissedIndex)
                                  ]
                                : orderedIds

                              const nextBatterId = candidates.find(
                                id => !outIds.includes(id) && id !== survivorId
                              )

                              if (dismissedId === lastBall.striker_id) {
                                strikerId = nextBatterId || ''
                                nonStrikerId = survivorId || ''
                              } else {
                                strikerId = survivorId || ''
                                nonStrikerId = nextBatterId || ''
                              }

                              if (isOverEnd) [strikerId, nonStrikerId] = [nonStrikerId, strikerId]
                            } else {
                              const lastExtraType = (lastBall.extra_type || '').toLowerCase()
                              const ballRuns =
                                Number(lastBall.runs_scored || 0) +
                                (['bye', 'leg bye'].includes(lastExtraType)
                                  ? Number(lastBall.extra_runs || 0)
                                  : 0)
                              if (ballRuns % 2 === 1) [strikerId, nonStrikerId] = [nonStrikerId, strikerId]
                              if (isOverEnd) [strikerId, nonStrikerId] = [nonStrikerId, strikerId]
                            }
                          }

                          const batters = [
                            { id: strikerId, isStriker: true },
                            { id: nonStrikerId, isStriker: false }
                          ].filter(b => b.id)

                          const currentBatterRows = batters.map(b => {
                            const s = battingStats.find(item => item.playerId === b.id)
                            return {
                              playerId: b.id,
                              isStriker: b.isStriker,
                              runs: s?.runs || 0,
                              balls: s?.balls || 0,
                              fours: s?.fours || 0,
                              sixes: s?.sixes || 0
                            }
                          })

                          const strikeRateOf = row =>
                            row.balls > 0 ? (row.runs / row.balls) * 100 : 0

                          const rankedBatters = [...battingStats].sort((a, b) => {
                            if (b.runs !== a.runs) return b.runs - a.runs
                            return strikeRateOf(b) - strikeRateOf(a)
                          })

                          const currentBowler = currentBowlerId
                            ? (bowlingStats.find(item => item.playerId === currentBowlerId) ||
                                { playerId: currentBowlerId, balls: 0, runs: 0, wickets: 0 })
                            : undefined

                          const getMaidens = id => {
                            let legal = 0
                            const overs = new Map()
                            inningsDeliveries.forEach(b => {
                              const o = Math.floor(legal / 6)
                              if (b.bowler_id === id) {
                                if (!overs.has(o)) overs.set(o, { l: 0, r: 0 })
                                const d = overs.get(o)
                                d.r += Number(b.runs_scored || 0) +
                                  (['bye', 'leg bye'].includes((b.extra_type || '').toLowerCase())
                                    ? 0 : Number(b.extra_runs || 0))
                                if (b.is_legal_ball) d.l += 1
                              }
                              if (b.is_legal_ball) legal += 1
                            })
                            return [...overs.values()].filter(d => d.l === 6 && d.r === 0).length
                          }

                          const th = { padding: 10 }
                          const td = { textAlign: 'center', padding: 10 }

                          return (
                            <>
                              <div style={{
                                background: 'linear-gradient(145deg, #15324f, #1f4d73)',
                                color: 'white', padding: '14px 14px 12px', borderRadius: 12,
                                margin: '12px 12px 18px',
                                boxShadow: '0 4px 12px rgba(15, 35, 55, 0.15)'
                              }}>
                                <div style={{
                                  display: 'flex', justifyContent: 'space-between',
                                  alignItems: 'flex-start', gap: 12, paddingBottom: 12,
                                  borderBottom: '1px solid rgba(203, 213, 225, 0.22)',
                                  position: 'relative'
                                }}>
                                  <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                                    <span className={`public-status ${isMatchCompleted ? 'completed' : ''}`}
                                    style={{
                                      padding: '4px 15px',
                                      fontSize: 10,
                                      position: 'absolute',
                                      left: '50%',
                                      transform: 'translateX(-50%)',
                                      margin: 0,
                                      zIndex: 2,
                                      whiteSpace: 'nowrap'
                                    }}
                                    >
                                      {isMatchCompleted
                                        ? (matchResult?.is_tied && !matchResult?.winner_team_id
                                            ? 'MATCH TIED'
                                            : 'MATCH COMPLETED')
                                        : selectedInningsIsSuper
                                          ? '● SUPER OVER LIVE'
                                          : '● LIVE'}
                                    </span>
                                    <div style={{
                                      fontSize: 22, fontWeight: 800, lineHeight: 1.2,
                                      marginTop: 8, color: '#ffffff', overflowWrap: 'anywhere'
                                    }}>
                                      {getTeamName(selectedInnings.batting_team_id)}
                                    </div>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: '#bfdbfe', marginTop: 3 }}>
                                      {getInningsLabel(selectedInnings, selectedMatchInnings)}
                                    </div>
                                    {target > 0 && (
                                      <div style={{ fontSize: 12, fontWeight: 700, color: '#bfdbfe', marginTop: 3 }}>
                                        Target: {target}
                                      </div>
                                    )}
                                  </div>

                                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                    <div style={{ fontSize: 36, lineHeight: 1.1, fontWeight: 800, color: '#ffffff' }}>
                                      {totalRuns}/{totalWickets}
                                    </div>
                                    <div style={{ fontSize: 14, fontWeight: 700, color: '#dbeafe', marginTop: 3 }}>
                                      ({formatOvers(legalBalls)}/{totalOvers} ov)
                                    </div>
                                    <div style={{ fontSize: 12, fontWeight: 600, color: '#bfdbfe', marginTop: 4 }}>
                                      Extras: {extras} | RR: {formatRunRate(totalRuns, legalBalls)}
                                    </div>
                                  </div>
                                </div>

                                {isMatchCompleted && (
                                  <div className="public-result">
                                    <h3>🏆 Match Result</h3>
                                    <p>{matchResultText || 'Match completed'}</p>
                                  </div>
                                )}

                                {batters.length > 0 && (
                                  <div style={{ width: '100%', maxWidth: 420, margin: '12px auto 0' }}>
                                    <div style={{
                                      display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 70px 56px',
                                      gap: 10, padding: '0 11px 4px', color: '#94a3b8',
                                      fontSize: 11, fontWeight: 700, letterSpacing: 0.5
                                    }}>
                                      <span>BATTER</span>
                                      <span style={{ textAlign: 'right' }}>R (B)</span>
                                      <span style={{ textAlign: 'right' }}>SR</span>
                                    </div>

                                    {batters.map((batter, index) => {
                                      const s = battingStats.find(item => item.playerId === batter.id)
                                      const sr = s && s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : '0.0'

                                      return (
                                        <div
                                          key={batter.id}
                                          style={{
                                            display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 70px 56px',
                                            alignItems: 'center', gap: 10, padding: '10px 11px',
                                            marginBottom: index === 0 ? 5 : 0, borderRadius: 8,
                                            background: batter.isStriker ? 'rgba(134, 239, 172, 0.18)' : 'transparent',
                                            border: batter.isStriker ? '1px solid rgba(134, 239, 172, 0.55)' : '1px solid transparent'
                                          }}
                                        >
                                          <div style={{
                                            minWidth: 0, display: 'flex', alignItems: 'center', gap: 7,
                                            color: batter.isStriker ? '#86efac' : '#f1f5f9',
                                            fontSize: 15, fontWeight: batter.isStriker ? 800 : 600,
                                            overflowWrap: 'anywhere'
                                          }}>
                                            <span>{getPlayerName(batter.id)}</span>
                                            {batter.isStriker && <span style={{ flexShrink: 0, fontSize: 16 }}>🏏</span>}
                                          </div>
                                          <strong style={{
                                            textAlign: 'right', whiteSpace: 'nowrap', fontSize: 16, fontWeight: 800,
                                            color: batter.isStriker ? '#86efac' : '#e2e8f0',
                                            fontVariantNumeric: 'tabular-nums'
                                          }}>
                                            {s?.runs || 0} ({s?.balls || 0})
                                          </strong>
                                          <span style={{
                                            textAlign: 'right', fontSize: 13, fontWeight: 700,
                                            color: batter.isStriker ? '#86efac' : '#cbd5e1',
                                            fontVariantNumeric: 'tabular-nums'
                                          }}>
                                            {sr}
                                          </span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}

                                {(currentBowler || (target > 0 && !isMatchCompleted)) && (
                                  <div style={{
                                    marginTop: 10, paddingTop: 10,
                                    borderTop: '1px solid rgba(203, 213, 225, 0.22)',
                                    textAlign: 'center', color: '#cbd5e1', fontSize: 14, lineHeight: 1.6
                                  }}>
                                    {currentBowler && (
                                      <div>
                                        Bowler:{' '}
                                        <strong style={{ color: '#ffffff', fontSize: 15 }}>
                                          {getPlayerName(currentBowler.playerId)}
                                        </strong>{' '}
                                        <strong style={{ color: '#86efac', fontSize: 15, whiteSpace: 'nowrap' }}>
                                          {currentBowler.runs}-{currentBowler.wickets} ({formatOvers(currentBowler.balls)})
                                        </strong>
                                      </div>
                                    )}

                                    {target > 0 && !isMatchCompleted && (
                                      <div style={{
                                        marginTop: 4, color: '#86efac',
                                        fontSize: 15, fontWeight: 800
                                      }}>
                                        {runsNeeded > 0
                                          ? `${runsNeeded} ${runsNeeded === 1 ? 'run' : 'runs'} needed in ${ballsRemaining} ${ballsRemaining === 1 ? 'ball' : 'balls'}`
                                          : 'TARGET ACHIEVED!'}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div style={{
                                  marginTop: 12,
                                  paddingTop: 12,
                                  borderTop: '1px solid rgba(203, 213, 225, 0.22)'
                                }}>
                                  <div style={{
                                    color: '#ffffff',
                                    fontSize: 12,
                                    fontWeight: 900,
                                    marginBottom: 10,
                                    textAlign: 'left'
                                  }}>
                                    {selectedInningsIsSuper ? 'SUPER OVER BALLS' : 'LAST 15 BALLS'}
                                  </div>

                                  <div className="public-ball-list">
                                    {ballHistory.slice(-15).map((ball, index) => {
                                      const isWicket = ball.is_wicket
                                      const isExtra = Boolean(ball.extra_type)
                                      const isBoundary =
                                        Number(ball.runs_scored) === 4 ||
                                        Number(ball.runs_scored) === 6

                                      return (
                                        <div
                                          key={ball.id || index}
                                          className={`public-ball ${
                                            isWicket
                                              ? 'wicket'
                                              : isExtra
                                                ? 'extra'
                                                : isBoundary
                                                  ? 'boundary'
                                                  : ''
                                          }`}
                                          title={ball.commentary || ''}
                                        >
                                          {ball.label}
                                        </div>
                                      )
                                    })}
                                  </div>
                                </div>
                              </div>

                              {selectedMatchInnings.length > 1 && (
                                <div style={{
                                  margin: '0 12px 20px', padding: 15, background: '#ffffff',
                                  borderRadius: 12, border: '1px solid #dbe3ec'
                                }}>
                                  <h3 style={{ margin: '0 0 8px', color: '#10243a' }}>📋 INNINGS SUMMARY</h3>

                                  {selectedMatchInnings.map(item => {
                                    const itemBalls = deliveries.filter(b => b.innings_id === item.id)

                                    return (
                                      <div className="public-batter-row" key={item.id}>
                                        <div>
                                          <strong>{getTeamName(item.batting_team_id)}</strong>
                                          <span style={{ display: 'block', fontSize: 11, marginTop: 2 }}>
                                            {getInningsLabel(item, selectedMatchInnings)}
                                          </span>
                                        </div>
                                        <strong style={{ whiteSpace: 'nowrap' }}>
                                          {getTotalRuns(itemBalls)}/{getTotalWickets(itemBalls)}{' '}
                                          <span>({formatOvers(getLegalBalls(itemBalls))})</span>
                                        </strong>
                                      </div>
                                    )
                                  })}
                                </div>
                              )}

                              <div style={{
                                margin: '0 12px 20px', padding: 15, background: '#ffffff',
                                borderRadius: 12, border: '1px solid #dbe3ec'
                              }}>
                                <h3 style={{ margin: '0 0 14px', color: '#10243a' }}>🏏 BATTING</h3>
                                <div className="live-stats-table-wrap">
                                  <table className="live-stats-table" style={{ width: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', background: 'white' }}>
                                    <thead>
                                      <tr style={{ background: '#10243a', color: 'white' }}>
                                        <th style={{ ...th, textAlign: 'left' }}>Batter</th>
                                        <th style={th}>R</th>
                                        <th style={th}>B</th>
                                        <th style={th}>4s</th>
                                        <th style={th}>6s</th>
                                        <th style={th}>SR</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {currentBatterRows.map(row => (
                                        <tr key={row.playerId} style={{
                                          background: row.isStriker ? '#dcfce7' : 'white',
                                          fontWeight: row.isStriker ? 'bold' : 'normal',
                                          borderBottom: '1px solid #e2e8f0'
                                        }}>
                                          <td className="live-stats-name-cell" style={{ textAlign: 'left', padding: 10 }}>
                                            {getPlayerName(row.playerId)}
                                            {row.isStriker && <span style={{ marginLeft: 5, fontSize: 13 }}>🏏</span>}
                                          </td>
                                          <td style={td}>{row.runs}</td>
                                          <td style={td}>{row.balls}</td>
                                          <td style={td}>{row.fours}</td>
                                          <td style={td}>{row.sixes}</td>
                                          <td style={td}>
                                            {row.balls > 0 ? ((row.runs / row.balls) * 100).toFixed(2) : '0.00'}
                                          </td>
                                        </tr>
                                      ))}
                                      {currentBatterRows.length === 0 && (
                                        <tr><td colSpan="6" style={{ padding: 15, textAlign: 'center' }}>Batting will appear after the first ball.</td></tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              <div style={{
                                margin: '0 12px 20px', padding: 15, background: '#ffffff',
                                borderRadius: 12, border: '1px solid #dbe3ec'
                              }}>
                                <h3 style={{ margin: '0 0 14px', color: '#10243a' }}>🔴 BOWLING</h3>
                                <div className="live-stats-table-wrap">
                                  <table className="live-stats-table" style={{ width: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', background: 'white' }}>
                                    <thead>
                                      <tr style={{ background: '#10243a', color: 'white' }}>
                                        <th style={{ ...th, textAlign: 'left' }}>Bowler</th>
                                        <th style={th}>O</th>
                                        <th style={th}>M</th>
                                        <th style={th}>R</th>
                                        <th style={th}>W</th>
                                        <th style={th}>ECON</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {bowlingStats.map(row => {
                                        const isCurrent = row.playerId === currentBowlerId
                                        return (
                                          <tr key={row.playerId} style={{
                                            background: isCurrent ? '#dcfce7' : 'white',
                                            fontWeight: isCurrent ? 'bold' : 'normal',
                                            borderBottom: '1px solid #e2e8f0'
                                          }}>
                                            <td className="live-stats-name-cell" style={{ textAlign: 'left', padding: 10 }}>
                                              {getPlayerName(row.playerId)}
                                            </td>
                                            <td style={td}>{formatOvers(row.balls)}</td>
                                            <td style={td}>{getMaidens(row.playerId)}</td>
                                            <td style={td}>{row.runs}</td>
                                            <td style={td}>{row.wickets}</td>
                                            <td style={td}>{row.balls > 0 ? ((row.runs * 6) / row.balls).toFixed(2) : '0.00'}</td>
                                          </tr>
                                        )
                                      })}
                                      {bowlingStats.length === 0 && (
                                        <tr><td colSpan="6" style={{ padding: 15, textAlign: 'center' }}>No bowling recorded yet.</td></tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              <div style={{
                                margin: '0 12px 20px', padding: 15, background: '#ffffff',
                                borderRadius: 12, border: '1px solid #dbe3ec'
                              }}>
                                <h3 style={{ margin: '0 0 14px', color: '#10243a' }}>📊 BATTING SCORECARD</h3>
                                <div className="live-stats-table-wrap">
                                  <table className="live-stats-table" style={{ width: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', background: 'white' }}>
                                    <thead>
                                      <tr style={{ background: '#10243a', color: 'white' }}>
                                        <th style={{ ...th, textAlign: 'left' }}>Batter</th>
                                        <th style={th}>R</th>
                                        <th style={th}>B</th>
                                        <th style={th}>4s</th>
                                        <th style={th}>6s</th>
                                        <th style={th}>SR</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {rankedBatters.map(row => {
                                        const isStriker = row.playerId === strikerId && !row.out
                                        return (
                                          <tr key={row.playerId} style={{
                                            background: isStriker ? '#dcfce7' : 'white',
                                            fontWeight: isStriker ? 'bold' : 'normal',
                                            borderBottom: '1px solid #e2e8f0'
                                          }}>
                                            <td className="live-stats-name-cell" style={{ textAlign: 'left', padding: 10 }}>
                                              {getPlayerName(row.playerId)}
                                              {isStriker && <span style={{ marginLeft: 5, fontSize: 13 }}>🏏</span>}
                                              {row.out && <span style={{ color: '#dc2626', marginLeft: 5, fontSize: 10 }}>OUT</span>}
                                            </td>
                                            <td style={td}>{row.runs}</td>
                                            <td style={td}>{row.balls}</td>
                                            <td style={td}>{row.fours}</td>
                                            <td style={td}>{row.sixes}</td>
                                            <td style={td}>
                                              {row.balls > 0 ? ((row.runs / row.balls) * 100).toFixed(2) : '0.00'}
                                            </td>
                                          </tr>
                                        )
                                      })}
                                      {rankedBatters.length === 0 && (
                                        <tr><td colSpan="6" style={{ padding: 15, textAlign: 'center' }}>Batting scorecard will appear after the first ball.</td></tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </>
                          )
                        })()}
                      </>
                    ) : (
                      <div className="public-live-score">
                        <div className="public-score-number">VS</div>
                        <p style={{ color: '#64748b' }}>
                          {isMatchCompleted ? 'Completed' : (selectedMatch.status || 'Upcoming')}
                        </p>
                        <span className={`public-status ${isMatchCompleted ? 'completed' : 'upcoming'}`}>
                          {isMatchCompleted ? 'MATCH COMPLETED' : 'UPCOMING MATCH'}
                        </span>
                        {isMatchCompleted && (
                          <div className="public-result">
                            <h3>🏆 Match Result</h3>
                            <p>{matchResultText || 'Match completed'}</p>
                          </div>
                        )}
                      </div>
                    )}

                  </div>

                  <p className="public-refresh-note">
                    {lastUpdated
                      ? `Last updated: ${lastUpdated.toLocaleTimeString()} · Auto refresh every 4 seconds`
                      : 'Updating score...'}
                  </p>
                </>
              )}
            </section>

            <section className="next-match">
              <h2>📅 Next Match</h2>

              <div className="match-card">
                {nextDatabaseMatch ? (
                  <>
                    <h3>
                      {getTeamName(nextDatabaseMatch.team1_id)} vs {getTeamName(nextDatabaseMatch.team2_id)}
                    </h3>
                    <p>Match {nextDatabaseMatch.match_number}</p>
                    <p>{nextDatabaseMatch.total_overs || 10} Overs Match</p>
                    <p>{nextDatabaseMatch.status || 'Upcoming'}</p>
                  </>
                ) : (
                  <>
                    <h3>
                      {getTeamName(nextMatch.team1Id)} vs {getTeamName(nextMatch.team2Id)}
                    </h3>
                    <p>{nextMatch.name} | Round {nextMatch.round}</p>
                    <p>Upcoming Match</p>
                  </>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'Live Score' && (
          <section className="public-section-card">
            <h3>🏅 Tournament Awards</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <div style={{ padding: 14, borderRadius: 10, background: '#eff6ff' }}>
                <strong>Man of the Match</strong>
                <p style={{ margin: '7px 0 0' }}>{manOfTheMatchAward ? getPlayerName(manOfTheMatchAward.player_id) : 'Not selected yet'}</p>
                {selectedMatch && <small>Match {selectedMatch.match_number}</small>}
              </div>
              <div style={{ padding: 14, borderRadius: 10, background: '#fffbeb' }}>
                <strong>Man of the Series</strong>
                <p style={{ margin: '7px 0 0' }}>{manOfTheSeriesAward ? getPlayerName(manOfTheSeriesAward.player_id) : 'Not selected yet'}</p>
              </div>
            </div>
            <h3 style={{ marginTop: 18 }}>All Match Awards</h3>
            {matchAwards.length ? (
              <div className="public-table-wrap">
                <table className="public-table">
                  <thead><tr><th>Match</th><th>Man of the Match</th></tr></thead>
                  <tbody>{matchAwards
                    .map(award => {
                      const awardedMatch = matches.find(m => m.id === award.match_id)
                      return <tr key={award.id}>
                        <td>Match {awardedMatch?.match_number ?? '-'}</td>
                        <td className="public-player-name">{getPlayerName(award.player_id)}</td>
                      </tr>
                    })}</tbody>
                </table>
              </div>
            ) : <p>No Man of the Match awards selected yet.</p>}
          </section>
        )}

        {activeTab === 'Player Stats' && (
          <section className="public-section-card">
            <h2>📊 Overall Player Statistics</h2>
            <p>Complete tournament performance — batting and bowling. (Super Over stats are not counted.)</p>
            <div className="public-table-wrap">
              <table className="public-table" style={{ minWidth: 680 }}>
                <thead><tr><th>Player</th><th>Mat</th><th>Runs</th><th>Wkts</th><th>Balls</th><th>SR</th><th>Overs</th><th>Econ</th></tr></thead>
                <tbody>{overallPlayerStats.map(p => <tr key={p.id}>
                  <td className="public-player-name">{p.name}</td><td>{p.matchesPlayed}</td><td>{p.runs}</td><td>{p.wickets}</td><td>{p.ballsFaced}</td><td>{p.strikeRate}</td><td>{p.oversBowled}</td><td>{p.economy}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === 'Schedule' && scorecardMatch && (
          <Scorecard
            key={scorecardMatch.id}
            match={scorecardMatch}
            matchInnings={getMatchInnings(scorecardMatch.id)}
            deliveries={deliveries}
            battingOrders={battingOrders}
            players={players}
            getTeamName={getTeamName}
            getPlayerName={getPlayerName}
            resultText={buildResultText(scorecardMatch)}
            isCompleted={
              matchResults.some(item => item.match_id === scorecardMatch.id) ||
              isDoneStatus(scorecardMatch.status)
            }
            onBack={() => setScorecardMatchId(null)}
          />
        )}

        {activeTab === 'Schedule' && !scorecardMatch && (
          <section className="next-match">
            <h2>📅 Tournament Schedule</h2>

            {matches.length > 0 ? (
              [1, 2, 3].map(round => {
                const roundMatches = matches.filter(
                  match => Number(match.round_number || 1) === round
                )

                if (roundMatches.length === 0) return null

                return (
                  <div className="round-section" key={round}>
                    <h3 className="round-heading">ROUND {round}</h3>

                    {roundMatches.map(match => {
                      const result = matchResults.find(item => item.match_id === match.id)
                      const hasScorecard = innings.some(item => item.match_id === match.id)

                      return (
                        <div
                          className={`schedule-card ${hasScorecard ? 'clickable' : ''}`}
                          key={match.id}
                          onClick={() => {
                            if (!hasScorecard) return
                            setScorecardMatchId(match.id)
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                          }}
                        >
                          <div className="schedule-match-info">
                            <span className="match-number">Match {match.match_number}</span>
                            <span className="match-status">
                              {result ? 'Completed' : match.status}
                            </span>
                          </div>

                          <div className="schedule-teams">
                            <span>{getTeamName(match.team1_id)}</span>
                            <strong>VS</strong>
                            <span>{getTeamName(match.team2_id)}</span>
                          </div>

                          <p className="match-overs">
                            {match.total_overs || 10} Overs Match
                          </p>

                          {result && (
                            <p style={{ textAlign: 'center', fontWeight: 700 }}>
                              {buildResultText(match) || result.result_description}
                            </p>
                          )}

                          {hasScorecard && (
                            <p className="scorecard-link">View Scorecard ›</p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              })
            ) : (
              [1, 2, 3].map(round => (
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
              ))
            )}
          </section>
        )}

        {activeTab === 'Teams' && (
          <section className="teams-section">
            <h2>🏏 Tournament Teams</h2>

            {loadingTeams && (
              <p className="teams-message">Loading teams...</p>
            )}

            {teamError && (
              <p className="teams-error">Error loading teams: {teamError}</p>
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
                                  <td className="player-name-cell">{player.name}</td>
                                  <td>{player.jersey_number || '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="no-players">No players registered yet.</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'Points Table' && (
          <>
            <section className="points">
              <h2>🏆 Points Table</h2>

              {loadingPoints ? (
                <p>Loading points table...</p>
              ) : pointsError ? (
                <p className="teams-error">
                  Error loading points table: {pointsError}
                </p>
              ) : (
                <div className="public-table-wrap">
                  <table className="public-table">
                    <thead>
                      <tr>
                        <th>Pos</th>
                        <th>Team</th>
                        <th>Played</th>
                        <th>Won</th>
                        <th>Lost</th>
                        <th>Tied</th>
                        <th>NRR</th>
                        <th>Points</th>
                      </tr>
                    </thead>

                    <tbody>
                      {sortedPoints.map((row, index) => (
                        <tr key={row.id}>
                          <td><strong>{index + 1}</strong></td>
                          <td className="public-player-name">{getTeamName(row.team_id)}</td>
                          <td>{row.matches_played || 0}</td>
                          <td>{row.matches_won || 0}</td>
                          <td>{row.matches_lost || 0}</td>
                          <td>{row.matches_tied || 0}</td>
                          <td>{Number(row.net_run_rate || 0).toFixed(3)}</td>
                          <td><strong>{row.points || 0}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {!loadingPoints && !pointsError && sortedPoints.length === 0 && (
                <p className="public-empty">
                  Points table will be updated after match results are recorded.
                </p>
              )}
            </section>

            <section className="playoff-section">
              <h2>🏏 TOURNAMENT PLAYOFFS</h2>

              {!allLeagueMatchesCompleted ? (
                <div className="playoff-waiting">
                  <h3>⏳ PLAYOFFS NOT STARTED YET</h3>
                  <p>
                    All league round matches must be completed first.
                  </p>
                  <p>
                    Top 3 teams will qualify after the final Points Table is ready.
                  </p>
                  <p>
                    League matches completed: {completedLeagueMatches} / {leagueMatches.length}
                  </p>
                </div>
              ) : !playoffsReady ? (
                <div className="playoff-waiting">
                  <h3>⏳ WAITING FOR FINAL POINTS TABLE</h3>
                  <p>
                    League matches are completed. The playoff chart will show the
                    qualified teams after the Top 3 standings are available.
                  </p>
                </div>
              ) : (
                <p className="playoff-subtitle">
                  TOP 3 TEAMS • ROAD TO THE CHAMPIONSHIP
                </p>
              )}

              <div className="playoff-scroll">
                <div className="playoff-chart">
                  <div className="playoff-column-title playoff-rank-title">
                    FINAL POINTS TABLE
                  </div>

                  <div className="playoff-column-title playoff-semi-title">
                    SEMI FINAL
                  </div>

                  <div className="playoff-column-title playoff-final-title">
                    GRAND FINAL
                  </div>

                  <svg
                    className="playoff-svg"
                    viewBox="0 0 920 520"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="playoffArrowBlue"
                        markerWidth="9"
                        markerHeight="9"
                        refX="7"
                        refY="4"
                        orient="auto"
                      >
                        <path d="M0,0 L8,4 L0,8 Z" fill="#2563eb" />
                      </marker>

                      <marker
                        id="playoffArrowGreen"
                        markerWidth="9"
                        markerHeight="9"
                        refX="7"
                        refY="4"
                        orient="auto"
                      >
                        <path d="M0,0 L8,4 L0,8 Z" fill="#16a34a" />
                      </marker>
                    </defs>

                    <path
                      className="playoff-arrow-line"
                      d="M215 297 H300 V310 H365"
                      markerEnd="url(#playoffArrowBlue)"
                    />

                    <path
                      className="playoff-arrow-line"
                      d="M215 432 H320 V370 H365"
                      markerEnd="url(#playoffArrowBlue)"
                    />

                    <path
                      className="playoff-arrow-line playoff-arrow-direct"
                      d="M215 162 H625 V280 H700"
                      markerEnd="url(#playoffArrowGreen)"
                    />

                    <path
                      className="playoff-arrow-line playoff-arrow-winner"
                      d="M565 340 H640 V330 H700"
                      markerEnd="url(#playoffArrowGreen)"
                    />
                  </svg>

                  {[0, 1, 2].map(index => {
                    const row = playoffsReady ? playoffTeams[index] : null
                    const labels = ['🥇 1st PLACE', '🥈 2nd PLACE', '🥉 3rd PLACE']
                    const classes = ['playoff-rank1', 'playoff-rank2', 'playoff-rank3']

                    return (
                      <div
                        key={index}
                        className={`playoff-node ${classes[index]}`}
                      >
                        <strong>{labels[index]} TEAM</strong>
                        <small>
                          {row ? getTeamName(row.team_id) : 'TO BE DECIDED'}
                        </small>
                        {row && (
                          <>
                            <small>{row.points || 0} Points</small>
                            <small>NRR: {Number(row.net_run_rate || 0).toFixed(3)}</small>
                          </>
                        )}
                      </div>
                    )
                  })}

                  <div className="playoff-node playoff-semi">
                    <div className="playoff-match-label">SEMI FINAL</div>
                    <div className="playoff-match-team">
                      2nd: {playoffsReady ? getTeamName(playoffTeams[1].team_id) : 'TO BE DECIDED'}
                    </div>
                    <div className="playoff-vs">VS</div>
                    <div className="playoff-match-team">
                      3rd: {playoffsReady ? getTeamName(playoffTeams[2].team_id) : 'TO BE DECIDED'}
                    </div>
                  </div>

                  <div className="playoff-node playoff-final">
                    <div className="playoff-match-label">🏆 GRAND FINAL</div>
                    <div className="playoff-match-team">
                      1st: {playoffsReady ? getTeamName(playoffTeams[0].team_id) : 'TO BE DECIDED'}
                    </div>
                    <div className="playoff-vs">VS</div>
                    <div className="playoff-match-team">
                      SEMI FINAL WINNER
                    </div>
                  </div>
                </div>
              </div>

              <p className="playoff-legend">
                1st Place qualifies directly for the Grand Final.
                <br />
                2nd vs 3rd play the Semi Final. The winner faces 1st Place in the Grand Final.
              </p>
            </section>
          </>
        )}
      </main>

      <footer className="footer">
        <h3>📞 Support & Contact</h3>

        <div className="contact-list">
          <div style={{ margin: '4px 0' }}>
            <strong>Prashant Kagankar:</strong> +91 70573 05097
          </div>

          <div style={{ margin: '4px 0' }}>
            <strong>Anil Bamne:</strong> +91 88792 92858
          </div>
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
        <Route path={`${basePath}/player-stats`} element={<Home />} />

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