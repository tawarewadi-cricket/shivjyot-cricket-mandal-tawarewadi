import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import './App.css'

// Out hua player: run out me non-striker bhi ho sakta hai, warna striker
const getDismissedId = ball => ball.dismissed_player_id || ball.striker_id

// Super Over me kitne wicket par team all out hogi
const SO_MAX_WICKETS = 2

function SupportFooter() {
  return (
    <footer className="footer">
      <h3>📞 Support &amp; Contact</h3>
      <div className="contact-list">
        <a href="tel:+917057305097">
          <strong>Prashant Kagankar:</strong> +91 70573 05097
        </a>
        <a href="tel:+918879292858">
          <strong>Anil Bamne:</strong> +91 88792 92858
        </a>
      </div>
      <p>© 2026 Shivjyot Cricket Mandal - Tawarewadi</p>
    </footer>
  )
}

function Admin() {
  const [adminName, setAdminName] = useState('')
  const [adminCode, setAdminCode] = useState('')
  const [password, setPassword] = useState('')
  const [adminToken, setAdminToken] = useState(() => {
    try {
      return localStorage.getItem('shivjyot_admin_session_token') || ''
    } catch {
      return ''
    }
  })

  const [loginError, setLoginError] = useState('')
  const [loading, setLoading] = useState(false)
  const [lockSeconds, setLockSeconds] = useState(0)
  const [matches, setMatches] = useState([])
  const [teams, setTeams] = useState([])
  const [players, setPlayers] = useState([])
  const [dataReady, setDataReady] = useState(false)

  const [selectedMatch, setSelectedMatch] = useState(() => {
    try {
      return localStorage.getItem('shivjyot_selected_match') || ''
    } catch {
      return ''
    }
  })

  // MANUAL MATCH OVERS
  const [oversInput, setOversInput] = useState('10')

  const [inningsList, setInningsList] = useState([])
  const [currentInnings, setCurrentInnings] = useState(null)
  const [deliveries, setDeliveries] = useState([])
  const [battingTeam, setBattingTeam] = useState('')
  const [bowlingTeam, setBowlingTeam] = useState('')
  const [striker, setStriker] = useState('')
  const [nonStriker, setNonStriker] = useState('')
  const [bowler, setBowler] = useState('')
  const [wicketType, setWicketType] = useState('Bowled')
  const [runOutPicker, setRunOutPicker] = useState(false)
  const [battingOrder, setBattingOrder] = useState([])
  const [orderMessage, setOrderMessage] = useState('')
  const [editingBall, setEditingBall] = useState(null)
  const [editRuns, setEditRuns] = useState('0')
  const [editExtraType, setEditExtraType] = useState('')
  const [editExtraRuns, setEditExtraRuns] = useState('0')
  const [editIsWicket, setEditIsWicket] = useState(false)
  const [editWicketType, setEditWicketType] = useState('Bowled')
  const [editMessage, setEditMessage] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [tieDecision, setTieDecision] = useState('Super Over')
  const [tiePending, setTiePending] = useState(false)
  const [resultSaving, setResultSaving] = useState(false)
  const [matchResult, setMatchResult] = useState(null)
  const [allTournamentInnings, setAllTournamentInnings] = useState([])
  const [allTournamentDeliveries, setAllTournamentDeliveries] = useState([])
  const [playerAwards, setPlayerAwards] = useState([])
  const [awardPlayerId, setAwardPlayerId] = useState('')
  const [seriesPlayerId, setSeriesPlayerId] = useState('')
  const [awardMessage, setAwardMessage] = useState('')

  // OVERALL PLAYER STATISTICS sorting (default: sabse zyada runs wale upar)
  const [statsSort, setStatsSort] = useState({ key: 'runs', dir: 'desc' })

  // SUPER OVER (alag tables: normal match ke innings / deliveries ko touch nahi karta)
  const [soRounds, setSoRounds] = useState([])
  const [soInnings, setSoInnings] = useState([])
  const [soDeliveries, setSoDeliveries] = useState([])
  const [soStriker, setSoStriker] = useState('')
  const [soNonStriker, setSoNonStriker] = useState('')
  const [soBowler, setSoBowler] = useState('')
  const [soWicketType, setSoWicketType] = useState('Bowled')
  const [soRunOutPicker, setSoRunOutPicker] = useState(false)
  const [soTieChoice, setSoTieChoice] = useState('Another Super Over')
  const [soSaving, setSoSaving] = useState(false)
  const [soMessage, setSoMessage] = useState('')

  // SUPER OVER BALL EDIT
  const [soEditingBall, setSoEditingBall] = useState(null)
  const [soEditRuns, setSoEditRuns] = useState('0')
  const [soEditExtraType, setSoEditExtraType] = useState('')
  const [soEditExtraRuns, setSoEditExtraRuns] = useState('0')
  const [soEditIsWicket, setSoEditIsWicket] = useState(false)
  const [soEditWicketType, setSoEditWicketType] = useState('Bowled')
  const [soEditMessage, setSoEditMessage] = useState('')

  const soLatestRound = soRounds[soRounds.length - 1] || null
  const soRoundInnings = soLatestRound
    ? soInnings
        .filter(item => item.round_id === soLatestRound.id)
        .sort((a, b) => a.innings_number - b.innings_number)
    : []
  const soLiveInnings = soRoundInnings.find(item => item.status === 'Live') || null

  useEffect(() => {
    if (lockSeconds <= 0) return
    const timer = setInterval(() => {
      setLockSeconds(value => Math.max(0, value - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [lockSeconds])

  // LOGIN
  const handleLogin = async (e) => {
    e.preventDefault()
    if (loading || lockSeconds > 0) return

    if (!adminName.trim() || !adminCode || !password) {
      setLoginError('Please fill all fields.')
      return
    }

    if (!/^[0-9]{4}$/.test(adminCode)) {
      setLoginError('Admin Code must be exactly 4 digits.')
      return
    }

    setLoading(true)
    setLoginError('')

    const { data, error } = await supabase.rpc('admin_login', {
      p_name: adminName.trim(),
      p_code: adminCode,
      p_password: password
    })

    if (error) {
      setLoginError(error.message)
    } else if (data?.status === 'success') {
      localStorage.setItem('shivjyot_admin_session_token', data.token)
      setAdminToken(data.token)
      setPassword('')
      setAdminCode('')
    } else if (data?.status === 'locked') {
      setLockSeconds(data.seconds || 15)
      setLoginError('Too many wrong attempts.')
      setPassword('')
      setAdminCode('')
    } else {
      setLoginError(
        `Incorrect details. ${data?.attempts_left ?? 0} attempts left.`
      )
      setPassword('')
      setAdminCode('')
    }

    setLoading(false)
  }

  // LOGOUT
  const handleLogout = () => {
    localStorage.removeItem('shivjyot_admin_session_token')
    localStorage.removeItem('shivjyot_selected_match')

    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('shivjyot_live_')) {
        localStorage.removeItem(key)
      }
    })

    setAdminToken('')
    setAdminName('')
    setAdminCode('')
    setPassword('')
    setSelectedMatch('')
    setOversInput('10')
    setCurrentInnings(null)
    setDeliveries([])
    setInningsList([])
    setBattingOrder([])
    setStriker('')
    setNonStriker('')
    setBowler('')
    setRunOutPicker(false)
    setEditingBall(null)
    setMessage('')
    setDataReady(false)
    setTiePending(false)
    setMatchResult(null)
    setSoRounds([])
    setSoInnings([])
    setSoDeliveries([])
    setSoStriker('')
    setSoNonStriker('')
    setSoBowler('')
    setSoRunOutPicker(false)
    setSoEditingBall(null)
    setSoMessage('')
  }

  // LOAD DATA
  useEffect(() => {
    if (!adminToken) return
    let active = true

    const loadData = async () => {
      setDataReady(false)
      setMessage('Loading tournament data...')

      const [m, t, p, allI, allD, awards] = await Promise.all([
        supabase.from('matches').select('*').order('match_number'),
        supabase.from('teams').select('id, name'),
        supabase.from('players')
          .select('id, team_id, name, jersey_number, batting_order')
          .order('batting_order'),
        supabase.from('innings').select('*'),
        supabase.from('deliveries').select('*'),
        supabase.from('player_awards').select('*')
      ])

      if (!active) return

      if (m.error || t.error || p.error) {
        setMessage(m.error?.message || t.error?.message || p.error?.message)
        return
      }

      setMatches(m.data || [])
      setTeams(t.data || [])
      setPlayers(p.data || [])
      setAllTournamentInnings(allI.data || [])
      setAllTournamentDeliveries(allD.data || [])
      setPlayerAwards(awards.data || [])
      setDataReady(true)
      setMessage('')
    }

    loadData()
    return () => { active = false }
  }, [adminToken])

  const matchData = matches.find(m => m.id === selectedMatch)

  // Selected match ke saved overs ko input me show karo
  useEffect(() => {
    if (matchData) {
      setOversInput(String(matchData.total_overs || 10))
    } else {
      setOversInput('10')
    }
  }, [selectedMatch, matches])

  const teamName = id => teams.find(t => t.id === id)?.name || 'Select Team'
  const teamPlayers = teamId => players.filter(p => p.team_id === teamId)
  const battingPlayers = teamPlayers(battingTeam)
  const bowlingPlayers = teamPlayers(bowlingTeam)

  const dismissedPlayerIds = [
    ...new Set(
      deliveries
        .filter(ball => ball.is_wicket && getDismissedId(ball))
        .map(getDismissedId)
    )
  ]

  const selectBatter = (role, playerId) => {
    if (playerId && dismissedPlayerIds.includes(playerId)) {
      const player = players.find(p => p.id === playerId)
      const confirmed = window.confirm(
        `${player?.name || 'This player'} was previously given OUT. Has the umpire overturned the decision, allowing this player to bat again?`
      )
      if (!confirmed) return
    }

    if (role === 'striker') setStriker(playerId)
    else setNonStriker(playerId)
  }

  const savePlayerSelections = (inningsId, s, ns, b) => {
    if (!inningsId) return
    localStorage.setItem(
      `shivjyot_live_${inningsId}`,
      JSON.stringify({ striker: s, nonStriker: ns, bowler: b })
    )
  }

  // OPEN INNINGS
  const openInnings = async (innings) => {
    setCurrentInnings(innings)
    setBattingTeam(innings.batting_team_id)
    setBowlingTeam(innings.bowling_team_id)
    setEditingBall(null)
    setRunOutPicker(false)

    const savedSelection = (() => {
      try {
        return JSON.parse(
          localStorage.getItem(`shivjyot_live_${innings.id}`) || '{}'
        )
      } catch {
        return {}
      }
    })()

    const validBatters = teamPlayers(innings.batting_team_id)
    const validBowlers = teamPlayers(innings.bowling_team_id)

    const savedBowler = validBowlers.some(p => p.id === savedSelection.bowler)
      ? savedSelection.bowler
      : ''

    setBowler(savedBowler)

    const [ballResult, orderResult] = await Promise.all([
      supabase.from('deliveries')
        .select('*')
        .eq('innings_id', innings.id)
        .order('created_at'),
      supabase.from('innings_batting_order')
        .select('player_id, batting_position')
        .eq('innings_id', innings.id)
        .order('batting_position')
    ])

    if (ballResult.error) {
      setMessage(ballResult.error.message)
      return
    }

    const loadedDeliveries = ballResult.data || []
    setDeliveries(loadedDeliveries)

    if (orderResult.error) {
      setMessage(orderResult.error.message)
      return
    }

    let loadedBattingOrder = []

    if (orderResult.data?.length) {
      loadedBattingOrder = orderResult.data
        .map(row => validBatters.find(p => p.id === row.player_id))
        .filter(Boolean)
    } else {
      loadedBattingOrder = [...validBatters].sort(
        (a, b) => (a.batting_order || 999) - (b.batting_order || 999)
      )
    }

    setBattingOrder(loadedBattingOrder)

    const loadedDismissedIds = [
      ...new Set(
        loadedDeliveries
          .filter(ball => ball.is_wicket && getDismissedId(ball))
          .map(getDismissedId)
      )
    ]

    const availableBatters = loadedBattingOrder.filter(
      player => !loadedDismissedIds.includes(player.id)
    )

    const savedStriker = availableBatters.some(
      player => player.id === savedSelection.striker
    ) ? savedSelection.striker : ''

    const savedNonStriker = availableBatters.some(
      player =>
        player.id === savedSelection.nonStriker &&
        player.id !== savedStriker
    ) ? savedSelection.nonStriker : ''

    const defaultStriker = savedStriker || availableBatters[0]?.id || ''
    const defaultNonStriker = savedNonStriker ||
      availableBatters.find(player => player.id !== defaultStriker)?.id || ''

    setStriker(defaultStriker)
    setNonStriker(defaultNonStriker)
  }

  // LOAD MATCH RESULT
  const loadMatchResult = async (matchId) => {
    const { data, error } = await supabase
      .from('match_results')
      .select('*')
      .eq('match_id', matchId)
      .maybeSingle()

    if (error) {
      setMessage(error.message)
      return
    }

    setMatchResult(data || null)
    setTiePending(
      Boolean(
        data?.is_tied &&
        data?.tie_decision === 'Super Over' &&
        !data?.winner_team_id
      )
    )
  }

  // LOAD SUPER OVER DATA (alag Super Over tables se; normal match data ko touch nahi karta)
  const loadSuperOver = async (matchId, applySelection = false) => {
    if (!matchId) return

    const roundsResult = await supabase
      .from('super_over_rounds')
      .select('*')
      .eq('match_id', matchId)
      .order('round_number')

    if (roundsResult.error) {
      setSoMessage(roundsResult.error.message)
      return
    }

    const rounds = roundsResult.data || []
    setSoRounds(rounds)

    if (rounds.length === 0) {
      setSoInnings([])
      setSoDeliveries([])
      return
    }

    const inningsResult = await supabase
      .from('super_over_innings')
      .select('*')
      .in('round_id', rounds.map(round => round.id))
      .order('innings_number')

    if (inningsResult.error) {
      setSoMessage(inningsResult.error.message)
      return
    }

    const loadedInnings = inningsResult.data || []
    setSoInnings(loadedInnings)

    let loadedBalls = []

    if (loadedInnings.length > 0) {
      const ballsResult = await supabase
        .from('super_over_deliveries')
        .select('*')
        .in('innings_id', loadedInnings.map(item => item.id))
        .order('created_at')

      if (ballsResult.error) {
        setSoMessage(ballsResult.error.message)
        return
      }

      loadedBalls = ballsResult.data || []
    }

    setSoDeliveries(loadedBalls)

    if (applySelection) {
      const live = loadedInnings.find(item => item.status === 'Live')
      setSoStriker(live?.current_striker_id || '')
      setSoNonStriker(live?.current_non_striker_id || '')
      setSoBowler(live?.current_bowler_id || '')
    }
  }

  // LOAD MATCH INNINGS
  const loadInnings = async (matchId) => {
    if (!matchId) return

    setMessage('Loading match...')
    setTiePending(false)
    setMatchResult(null)
    setSoRounds([])
    setSoInnings([])
    setSoDeliveries([])
    setSoStriker('')
    setSoNonStriker('')
    setSoBowler('')
    setSoRunOutPicker(false)
    setSoEditingBall(null)
    setSoMessage('')

    const [inningsResult] = await Promise.all([
      supabase.from('innings')
        .select('*')
        .eq('match_id', matchId)
        .order('innings_number'),
      loadMatchResult(matchId)
    ])

    if (inningsResult.error) {
      setMessage(inningsResult.error.message)
      return
    }

    const list = inningsResult.data || []
    setInningsList(list)
    const live = list.find(i => i.status === 'Live')

    if (live) {
      await openInnings(live)
    } else {
      setCurrentInnings(null)
      setDeliveries([])
      setBattingOrder([])
      setStriker('')
      setNonStriker('')
      setBowler('')
      setEditingBall(null)

      if (list.length === 1) {
        setBattingTeam(list[0].bowling_team_id)
        setBowlingTeam(list[0].batting_team_id)
      } else if (list.length === 0) {
        const selected = matches.find(m => m.id === matchId)
        if (selected) {
          setBattingTeam(selected.team1_id)
          setBowlingTeam(selected.team2_id)
        }
      }
    }

    await loadSuperOver(matchId, true)

    setMessage('')
  }

  useEffect(() => {
    if (!adminToken || !dataReady || !selectedMatch) return

    if (!matches.some(m => m.id === selectedMatch)) {
      setSelectedMatch('')
      localStorage.removeItem('shivjyot_selected_match')
      return
    }

    loadInnings(selectedMatch)
  }, [adminToken, dataReady, selectedMatch])

  // Selected match controls: restart clears only this match's scoring data; cancel preserves it.
  const manageSelectedMatch = async (action) => {
    if (!matchData || !selectedMatch || saving) return

    const actionLabel = action === 'restart' ? 'RESTART' : 'CANCEL'
    const confirmation = action === 'restart'
      ? `Restart Match ${matchData.match_number}? All scoring data for this match, including innings, deliveries, result and Super Over records, will be cleared. The fixture will return to Upcoming. Other matches will not be affected.`
      : `Cancel Match ${matchData.match_number}? Its current scoring records will be preserved and only its status will change to Cancelled. Other matches will not be affected.`

    if (!window.confirm(confirmation)) return

    setSaving(true)
    setMessage(`${actionLabel} MATCH IN PROGRESS...`)

    const { data, error } = await supabase.rpc('admin_manage_match', {
      p_token: adminToken,
      p_match_id: selectedMatch,
      p_action: action
    })

    if (error) {
      setMessage(`Could not ${action} match: ${error.message}`)
      setSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setMessage(`Could not ${action} match: ${data?.status || 'Unknown error'}`)
      setSaving(false)
      return
    }

    const { data: updatedMatch, error: matchError } = await supabase
      .from('matches')
      .select('*')
      .eq('id', selectedMatch)
      .single()

    if (matchError) {
      setMessage(`${actionLabel} completed, but match refresh failed: ${matchError.message}`)
      setSaving(false)
      return
    }

    setMatches(previous => previous.map(item => item.id === selectedMatch ? updatedMatch : item))

    if (action === 'restart') {
      // Restart ke baad tournament-wide data dobara load karo, taaki
      // Overall Player Statistics aur awards purana data na dikhayein.
      const [freshInnings, freshDeliveries, freshAwards] = await Promise.all([
        supabase.from('innings').select('*'),
        supabase.from('deliveries').select('*'),
        supabase.from('player_awards').select('*')
      ])

      if (!freshInnings.error) setAllTournamentInnings(freshInnings.data || [])
      if (!freshDeliveries.error) setAllTournamentDeliveries(freshDeliveries.data || [])
      if (!freshAwards.error) setPlayerAwards(freshAwards.data || [])

      setCurrentInnings(null)
      setDeliveries([])
      setInningsList([])
      setBattingOrder([])
      setStriker('')
      setNonStriker('')
      setBowler('')
      setEditingBall(null)
      setRunOutPicker(false)
      setTiePending(false)
      setMatchResult(null)
      setSoRounds([])
      setSoInnings([])
      setSoDeliveries([])
      setSoStriker('')
      setSoNonStriker('')
      setSoBowler('')
      setSoRunOutPicker(false)
      setSoEditingBall(null)
      setSoMessage('')
      setMessage(`Match ${matchData.match_number} restarted. All scoring data for this match was cleared and status is Upcoming. Points table updated.`)
    } else {
      setMessage(`Match ${matchData.match_number} cancelled. Existing scoring data was preserved. Points table updated.`)
    }

    setSaving(false)
  }

  // SCORE
  const totalRuns = deliveries.reduce(
    (sum, ball) => sum +
      Number(ball.runs_scored || 0) +
      Number(ball.extra_runs || 0), 0
  )

  const totalWickets = deliveries.filter(ball => ball.is_wicket).length
  const legalBalls = deliveries.filter(ball => ball.is_legal_ball).length
  const oversText = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`

  const getBallLabel = ball => {
    const runs = Number(ball.runs_scored || 0)
    const extraRuns = Number(ball.extra_runs || 0)
    const extraType = (ball.extra_type || '').toLowerCase()

    if (ball.is_wicket) return 'W'
    // Declared runs ko ball history mein unke button labels ke saath dikhayein.
    if (['D1', 'D2', 'BD1', 'BD2'].includes(ball.commentary)) return ball.commentary
    if (extraType === 'wide') return extraRuns > 1 ? `WD+${extraRuns - 1}` : 'WD'
    if (extraType === 'no ball' || extraType === 'noball') return `NB+${runs + extraRuns}`
    if (extraType === 'bye') return `B${extraRuns}`
    if (extraType === 'leg bye') return `LB${extraRuns}`
    if (runs === 0) return '•'
    return String(runs + extraRuns)
  }

  const ballHistory = (() => {
    let legalCount = 0
    return deliveries.map(ball => {
      const overNumber = Math.floor(legalCount / 6) + 1
      const ballNumber = (legalCount % 6) + 1
      if (ball.is_legal_ball) legalCount += 1
      return { ...ball, overNumber, ballNumber, label: getBallLabel(ball) }
    })
  })()

  const extras = deliveries.reduce(
    (sum, ball) => sum + Number(ball.extra_runs || 0), 0
  )

  // IPL STYLE BATTING STATISTICS - only players who have faced a ball or are out
  const battingStats = (() => {
    const stats = {}

    deliveries.forEach(ball => {
      const playerId = ball.striker_id
      if (playerId) {
        if (!stats[playerId]) {
          stats[playerId] = {
            id: playerId, runs: 0, ballsFaced: 0, fours: 0, sixes: 0,
            isOut: false, strikeRate: '0.00', isStriker: playerId === striker
          }
        }

        const row = stats[playerId]
        row.runs += Number(ball.runs_scored || 0)
        if (!['wide', 'no ball', 'noball'].includes(String(ball.extra_type || '').toLowerCase())) row.ballsFaced += 1
        if (Number(ball.runs_scored || 0) === 4) row.fours += 1
        if (Number(ball.runs_scored || 0) === 6) row.sixes += 1
      }

      if (ball.is_wicket) {
        const outId = ball.dismissed_player_id || playerId
        if (outId) {
          if (!stats[outId]) {
            stats[outId] = {
              id: outId, runs: 0, ballsFaced: 0, fours: 0, sixes: 0,
              isOut: false, strikeRate: '0.00', isStriker: outId === striker
            }
          }
          stats[outId].isOut = true
        }
      }
    })

    return Object.values(stats).map(row => ({
      ...row,
      name: battingPlayers.find(player => player.id === row.id)?.name || 'Unknown Player',
      strikeRate: row.ballsFaced > 0
        ? ((row.runs / row.ballsFaced) * 100).toFixed(2)
        : '0.00',
      isStriker: row.id === striker && !row.isOut
    })).sort((a, b) => {
      if (b.runs !== a.runs) return b.runs - a.runs
      return Number(b.strikeRate) - Number(a.strikeRate)
    })
  })()

  // IPL STYLE BOWLING STATISTICS
  const bowlingStats = bowlingPlayers.map(player => {
    const playerBalls = deliveries.filter(ball => ball.bowler_id === player.id)
    const legal = playerBalls.filter(ball => ball.is_legal_ball).length

    const conceded = playerBalls.reduce((sum, ball) => {
      const extraType = ball.extra_type
      const chargedRuns = Number(ball.runs_scored || 0) +
        (extraType === 'Bye' || extraType === 'Leg Bye'
          ? 0 : Number(ball.extra_runs || 0))
      return sum + chargedRuns
    }, 0)

    const wickets = playerBalls.filter(
      ball => ball.is_wicket &&
        !['Run Out', 'Retired Out'].includes(ball.wicket_type)
    ).length

    const overMap = new Map()
    let legalBallsBefore = 0

    deliveries.forEach(ball => {
      const overNumber = Math.floor(legalBallsBefore / 6)

      if (ball.bowler_id === player.id) {
        if (!overMap.has(overNumber)) {
          overMap.set(overNumber, { legalBalls: 0, runs: 0 })
        }

        const overData = overMap.get(overNumber)
        overData.runs += Number(ball.runs_scored || 0) +
          (ball.extra_type === 'Bye' || ball.extra_type === 'Leg Bye'
            ? 0 : Number(ball.extra_runs || 0))

        if (ball.is_legal_ball) overData.legalBalls += 1
      }

      if (ball.is_legal_ball) legalBallsBefore += 1
    })

    const maidens = [...overMap.values()].filter(
      over => over.legalBalls === 6 && over.runs === 0
    ).length

    const economy = legal > 0 ? (conceded * 6 / legal).toFixed(2) : '0.00'

    return {
      ...player, legal,
      overs: `${Math.floor(legal / 6)}.${legal % 6}`,
      maidens, runs: conceded, wickets, economy,
      isCurrentBowler: player.id === bowler
    }
  }).filter(player => playerBallsExist(player.id))

  function playerBallsExist(playerId) {
    return deliveries.some(ball => ball.bowler_id === playerId)
  }

  const targetRuns = Number(currentInnings?.target_runs || 0)
  const requiredRuns = Math.max(0, targetRuns - totalRuns)
  const remainingBalls = Math.max(
    0, (Number(matchData?.total_overs || 0) * 6) - legalBalls
  )
  const requiredRunRate = remainingBalls > 0
    ? (requiredRuns * 6 / remainingBalls).toFixed(2)
    : '0.00'

  const targetReached = currentInnings?.innings_number === 2 &&
    targetRuns > 0 && totalRuns >= targetRuns

  // CURRENT BATTER STATISTICS
  const getBatterScore = playerId => {
    const playerBalls = deliveries.filter(ball => ball.striker_id === playerId)
    const runs = playerBalls.reduce(
      (sum, ball) => sum + Number(ball.runs_scored || 0), 0
    )
    const balls = playerBalls.filter(ball =>
      !['wide', 'no ball', 'noball'].includes(String(ball.extra_type || '').toLowerCase())
    ).length
    return `${runs} (${balls})`
  }

  const strikerPlayer = battingPlayers.find(player => player.id === striker)
  const nonStrikerPlayer = battingPlayers.find(player => player.id === nonStriker)
  const currentBowlerStats = bowlingStats.find(player => player.id === bowler)

  // GET INNINGS SCORE
  const getInningsScore = async (inningsId) => {
    const { data, error } = await supabase
      .from('deliveries')
      .select('runs_scored, extra_runs, is_wicket, is_legal_ball')
      .eq('innings_id', inningsId)

    if (error) throw error
    const balls = data || []

    return {
      runs: balls.reduce(
        (sum, ball) => sum +
          Number(ball.runs_scored || 0) +
          Number(ball.extra_runs || 0), 0
      ),
      wickets: balls.filter(ball => ball.is_wicket).length,
      legalBalls: balls.filter(ball => ball.is_legal_ball).length
    }
  }

  // SAVE FINAL MATCH RESULT
  const saveFinalResult = async ({
    winnerTeamId, resultType, description, winningMargin, isTied, decision
  }) => {
    if (!matchData || resultSaving) return

    setResultSaving(true)
    setMessage('Saving match result...')

    const { data, error } = await supabase.rpc('admin_save_match_result', {
      p_token: adminToken,
      p_match_id: selectedMatch,
      p_winner_team_id: winnerTeamId,
      p_result_type: resultType,
      p_result_description: description,
      p_winning_margin: winningMargin,
      p_is_tied: isTied,
      p_tie_decision: decision
    })

    if (error) {
      setMessage(error.message)
      setResultSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      handleLogout()
      setResultSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setMessage(data?.status || 'Could not save match result.')
      setResultSaving(false)
      return
    }

    const finalMatch = Boolean(data.match_completed)

    if (finalMatch) {
      const { data: pointsData, error: pointsError } = await supabase.rpc(
        'admin_recalculate_points_table', { p_token: adminToken }
      )

      if (pointsError) {
        setMessage(`Result saved, but points table update failed: ${pointsError.message}`)
      } else if (pointsData?.status !== 'success') {
        setMessage(`Result saved, but points table update failed: ${pointsData?.status || 'Unknown error'}`)
      } else {
        setMessage('Match result saved! Points table updated successfully.')
      }
    } else {
      setMessage('Match tied! Super Over selected. Press START SUPER OVER below.')
    }

    const { data: updatedMatches } = await supabase
      .from('matches').select('*').order('match_number')

    if (updatedMatches) setMatches(updatedMatches)

    // Refresh tournament-wide innings and deliveries after the match is finalized.
    // These datasets were initially loaded at Admin login and otherwise stayed stale
    // while scoring continued in the same session, causing MOTM stats to show zero.
    if (finalMatch) {
      const [freshInnings, freshDeliveries] = await Promise.all([
        supabase.from('innings').select('*'),
        supabase.from('deliveries').select('*')
      ])

      if (freshInnings.error || freshDeliveries.error) {
        setMessage(
          `Match result saved, but player performance refresh failed: ${freshInnings.error?.message || freshDeliveries.error?.message}`
        )
      } else {
        setAllTournamentInnings(freshInnings.data || [])
        setAllTournamentDeliveries(freshDeliveries.data || [])
      }
    }

    await loadMatchResult(selectedMatch)
    setTiePending(!finalMatch && decision === 'Super Over')
    setResultSaving(false)
  }

  // FINISH MATCH
  const finishMatch = async () => {
    if (!matchData || inningsList.length < 2 || resultSaving) return

    const firstInnings = inningsList.find(item => Number(item.innings_number) === 1)
    const secondInnings = inningsList.find(item => Number(item.innings_number) === 2)

    if (!firstInnings || !secondInnings ||
      firstInnings.status !== 'Completed' ||
      secondInnings.status !== 'Completed') {
      setMessage('Both innings must be completed first.')
      return
    }

    setResultSaving(true)
    setMessage('Calculating match result...')

    try {
      const firstScore = await getInningsScore(firstInnings.id)
      const secondScore = await getInningsScore(secondInnings.id)

      if (secondScore.runs > firstScore.runs) {
        const wicketsRemaining = Math.max(0, 10 - secondScore.wickets)
        const ballsRemaining = Math.max(
          0, (Number(matchData.total_overs) * 6) - secondScore.legalBalls
        )
        const margin = `Won by ${wicketsRemaining} wickets (${ballsRemaining} balls remaining)`
        setResultSaving(false)
        await saveFinalResult({
          winnerTeamId: secondInnings.batting_team_id,
          resultType: 'Win', description: margin, winningMargin: margin,
          isTied: false, decision: null
        })
        return
      }

      if (firstScore.runs > secondScore.runs) {
        const runDifference = firstScore.runs - secondScore.runs
        const margin = `Won by ${runDifference} runs`
        setResultSaving(false)
        await saveFinalResult({
          winnerTeamId: firstInnings.batting_team_id,
          resultType: 'Win', description: margin, winningMargin: margin,
          isTied: false, decision: null
        })
        return
      }

      setResultSaving(false)
      setTiePending(true)
      setTieDecision('Super Over')
      setMessage('Match tied! Select how to decide the match.')
    } catch (error) {
      setMessage(error.message || 'Could not calculate match result.')
      setResultSaving(false)
    }
  }

  // SAVE TIE DECISION
  const saveTieDecision = async () => {
    if (!matchData || resultSaving) return
    await saveFinalResult({
      winnerTeamId: null,
      resultType: 'Tie',
      description: tieDecision === '1 Point Each'
        ? 'Match tied - 1 point each'
        : 'Match tied - Super Over required',
      winningMargin: 'Tie',
      isTied: true,
      decision: tieDecision
    })
  }

  // START INNINGS
  const startInnings = async () => {
    if (!matchData) {
      setMessage('Please select a match first.')
      return
    }

    const number = inningsList.length + 1
    if (number > 2) {
      setMessage('Both innings already created.')
      return
    }

    // First innings ke liye manual overs validate karo
    let selectedOvers = Number(oversInput)

    if (number === 1) {
      if (
        !String(oversInput).trim() ||
        !Number.isInteger(selectedOvers) ||
        selectedOvers <= 0
      ) {
        setMessage('Please enter a valid positive whole number for Overs.')
        return
      }
    }

    let selectedBattingTeam = battingTeam
    let selectedBowlingTeam = bowlingTeam

    if (number === 2) {
      const firstInnings = inningsList.find(i => Number(i.innings_number) === 1)

      if (!firstInnings) {
        setMessage('First innings record was not found.')
        return
      }

      if (firstInnings.status !== 'Completed') {
        setMessage('First innings must be completed before starting the second innings.')
        return
      }

      selectedBattingTeam = firstInnings.bowling_team_id
      selectedBowlingTeam = firstInnings.batting_team_id
      setBattingTeam(selectedBattingTeam)
      setBowlingTeam(selectedBowlingTeam)
    }

    if (!selectedBattingTeam || !selectedBowlingTeam) {
      setMessage('Select match and both teams.')
      return
    }

    if (selectedBattingTeam === selectedBowlingTeam) {
      setMessage('Batting and bowling teams must be different.')
      return
    }

    if (!teamPlayers(selectedBattingTeam).length ||
      !teamPlayers(selectedBowlingTeam).length) {
      setMessage('Players must be registered for both teams first.')
      return
    }

    setSaving(true)
    setMessage(number === 1 ? 'Saving match overs...' : 'Starting innings...')

    // First innings se pehle entered overs database me save karo
    if (number === 1) {
      const { data: oversData, error: oversError } = await supabase.rpc(
        'admin_set_match_overs',
        {
          p_token: adminToken,
          p_match_id: selectedMatch,
          p_total_overs: selectedOvers
        }
      )

      if (oversError) {
        setMessage(`Could not save match overs: ${oversError.message}`)
        setSaving(false)
        return
      }

      if (oversData?.status !== 'success') {
        setMessage(
          oversData?.status === 'innings_already_started'
            ? 'Innings has already started. Overs cannot be changed.'
            : oversData?.status || 'Could not save match overs.'
        )

        if (oversData?.status === 'unauthorized') handleLogout()

        setSaving(false)
        return
      }

      // Local match data bhi update karo
      setMatches(previous => previous.map(item =>
        item.id === selectedMatch
          ? { ...item, total_overs: selectedOvers }
          : item
      ))

      setMessage('Overs saved. Starting first innings...')
    }

    const { data, error } = await supabase.rpc('admin_start_innings', {
      p_token: adminToken,
      p_match_id: selectedMatch,
      p_innings_number: number,
      p_batting_team_id: selectedBattingTeam,
      p_bowling_team_id: selectedBowlingTeam
    })

    if (error) {
      setMessage(error.message)
      setSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setMessage(data?.status || 'Could not start innings.')
      if (data?.status === 'unauthorized') handleLogout()
      setSaving(false)
      return
    }

    let targetMessage = ''

    if (number === 2) {
      const { data: targetData, error: targetError } = await supabase.rpc(
        'admin_set_innings_target', { p_token: adminToken, p_innings_id: data.innings_id }
      )

      if (targetError) {
        targetMessage = `Innings started, but target could not be set: ${targetError.message}`
      } else if (targetData?.status !== 'success') {
        targetMessage = `Innings started, but target could not be set: ${targetData?.status || 'Unknown error'}`
      }
    }

    const { data: newInnings, error: fetchError } = await supabase
      .from('innings').select('*').eq('id', data.innings_id).single()

    if (fetchError) {
      setMessage(fetchError.message)
    } else {
      setInningsList(previous => [...previous, newInnings])
      await openInnings(newInnings)
      setMessage(
        targetMessage ||
        (number === 2
          ? `Second innings started! ${teamName(selectedBattingTeam)} need ${newInnings.target_runs} runs to win.`
          : `First innings started! Match is set for ${selectedOvers} overs.`)
      )
    }

    setSaving(false)
  }

  // SAVE BATTING ORDER
  const saveBattingOrder = async () => {
    if (!currentInnings || battingOrder.length === 0) {
      setOrderMessage('No players in batting order.')
      return
    }

    setSaving(true)
    setOrderMessage('Saving batting order...')

    const { data, error } = await supabase.rpc('admin_save_batting_order', {
      p_token: adminToken,
      p_innings_id: currentInnings.id,
      p_player_ids: battingOrder.map(p => p.id)
    })

    if (error) {
      setOrderMessage(error.message)
    } else if (data?.status === 'success') {
      setOrderMessage('Batting order saved successfully!')
    } else {
      setOrderMessage(data?.status || 'Could not save batting order.')
      if (data?.status === 'unauthorized') handleLogout()
    }

    setSaving(false)
  }

  const movePlayer = (index, direction) => {
    const next = [...battingOrder]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setBattingOrder(next)
    setOrderMessage('Order changed. Press SAVE BATTING ORDER.')
  }

  // RECORD BALL
  // outPlayerId: sirf Run Out me use hota hai (striker ya non-striker)
  const recordBall = async (type, outPlayerId = null) => {
    if (!currentInnings || saving) return

    if (targetReached) {
      setMessage('Target achieved! No more deliveries can be recorded.')
      return
    }

    if (!striker || !nonStriker || !bowler) {
      setMessage('Select striker, non-striker and bowler first.')
      return
    }

    if (striker === nonStriker) {
      setMessage('Striker and non-striker must be different.')
      return
    }

    if (currentInnings.status !== 'Live') {
      setMessage('This innings is not live.')
      return
    }

    let runs = 0
    let extraType = null
    let extraRuns = 0
    let isWicket = false
    let selectedWicketType = null
    let dismissedId = null

    if (['0', '1', '2', '3', '4', '6'].includes(type)) {
      runs = Number(type)
    } else if (type === 'WD') {
      extraType = 'Wide'
      extraRuns = 1
    } else if (type === 'NB' || /^NB[1-6]$/.test(type)) {
      // NB = 1 no-ball extra; NB1-NB6 add batter runs on top of that extra.
      extraType = 'No Ball'
      extraRuns = 1
      runs = type === 'NB' ? 0 : Number(type.slice(2))
    } else if (type === 'D1' || type === 'D2') {
      // D1 / D2 team declared runs hain: batter score nahi badhega.
      // Existing database function ke supported Bye extra type se save hote hain.
      extraType = 'Bye'
      extraRuns = type === 'D1' ? 1 : 2
    } else if (type === 'BD1' || type === 'BD2') {
      // Batter Declared: runs striker ke individual score aur team total mein jayenge.
      // Strike ko in runs ke odd/even hone se change nahi karna hai.
      runs = type === 'BD1' ? 1 : 2
    } else if (type === 'W') {
      isWicket = true
      selectedWicketType = wicketType
      dismissedId = outPlayerId === nonStriker ? nonStriker : striker
    }

    setSaving(true)
    setMessage('Saving delivery...')

    const { data, error } = await supabase.rpc('admin_record_delivery', {
      p_token: adminToken,
      p_innings_id: currentInnings.id,
      p_striker_id: striker,
      p_non_striker_id: nonStriker,
      p_bowler_id: bowler,
      p_runs_scored: runs,
      p_extra_type: extraType,
      p_extra_runs: extraRuns,
      p_is_wicket: isWicket,
      p_wicket_type: selectedWicketType,
      p_commentary: type === 'W' ? `Wicket - ${wicketType}` : type,
      p_dismissed_player_id: dismissedId
    })

    if (error) {
      setMessage(error.message)
      setSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      setMessage('Admin session expired. Login again.')
      handleLogout()
      setSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setMessage(data?.status || 'Could not save delivery.')
      setSaving(false)
      return
    }

    let inningsCompletionMessage = ''

    if (currentInnings.innings_number === 2 && targetRuns > 0) {
      const { data: ballRows, error: scoreError } = await supabase
        .from('deliveries')
        .select('runs_scored, extra_runs')
        .eq('innings_id', currentInnings.id)

      if (scoreError) {
        setMessage(scoreError.message)
        setSaving(false)
        return
      }

      const updatedRuns = (ballRows || []).reduce(
        (sum, ball) => sum +
          Number(ball.runs_scored || 0) +
          Number(ball.extra_runs || 0), 0
      )

      if (updatedRuns >= targetRuns) {
        const { data: completionData, error: completionError } =
          await supabase.rpc('admin_complete_innings', {
            p_token: adminToken,
            p_innings_id: currentInnings.id
          })

        if (completionError) {
          setMessage(`Ball saved, but innings completion failed: ${completionError.message}`)
          setSaving(false)
          return
        }

        if (completionData?.status !== 'success' &&
          completionData?.status !== 'target_not_reached') {
          setMessage(`Ball saved, but innings completion failed: ${completionData?.status}`)
          setSaving(false)
          return
        }

        inningsCompletionMessage = 'Target achieved!'
      }
    }

    const [ballResult, inningsResult] = await Promise.all([
      supabase.from('deliveries')
        .select('*')
        .eq('innings_id', currentInnings.id)
        .order('created_at'),
      supabase.from('innings')
        .select('*')
        .eq('id', currentInnings.id)
        .single()
    ])

    if (ballResult.error || inningsResult.error) {
      setMessage(ballResult.error?.message || inningsResult.error?.message)
      setSaving(false)
      return
    }

    const newBalls = ballResult.data || []
    const updatedInnings = inningsResult.data

    setDeliveries(newBalls)
    setCurrentInnings(updatedInnings)
    setInningsList(previous =>
      previous.map(item => item.id === updatedInnings.id ? updatedInnings : item)
    )

    const newLegalBalls = newBalls.filter(b => b.is_legal_ball).length
    const ballWasLegal = extraType !== 'Wide' && extraType !== 'No Ball'
    const isOverEnd = ballWasLegal && newLegalBalls > 0 && newLegalBalls % 6 === 0

    let nextStriker = striker
    let nextNonStriker = nonStriker

    if (isWicket) {
      const newlyDismissedIds = [
        ...new Set(
          newBalls
            .filter(ball => ball.is_wicket && getDismissedId(ball))
            .map(getDismissedId)
        )
      ]

      const orderedPlayers = battingOrder.length
        ? battingOrder
        : [...battingPlayers].sort(
            (a, b) => (a.batting_order || 999) - (b.batting_order || 999)
          )

      // Out hone wale ka crease khali hota hai, doosra batter apni jagah rehta hai
      const survivorId = dismissedId === striker ? nonStriker : striker

      const dismissedIndex = orderedPlayers.findIndex(
        player => player.id === dismissedId
      )

      const candidates = dismissedIndex >= 0
        ? [
            ...orderedPlayers.slice(dismissedIndex + 1),
            ...orderedPlayers.slice(0, dismissedIndex)
          ]
        : orderedPlayers

      const nextAvailableBatter = candidates.find(
        player =>
          !newlyDismissedIds.includes(player.id) &&
          player.id !== survivorId
      )

      const newBatterId = nextAvailableBatter?.id || ''

      if (dismissedId === striker) {
        nextStriker = newBatterId
        nextNonStriker = survivorId
      } else {
        nextStriker = survivorId
        nextNonStriker = newBatterId
      }
    } else {
      // D1 / D2 aur BD1 / BD2 par declared runs ki wajah se strike change nahi hoti.
      // Baaki deliveries ka existing strike-change logic same hai.
      const isDeclaredRuns = ['D1', 'D2', 'BD1', 'BD2'].includes(type)
      const crossingRuns = isDeclaredRuns ? 0 : runs +
        (extraType === 'Bye' || extraType === 'Leg Bye' ? extraRuns : 0)

      if (crossingRuns % 2 === 1) {
        nextStriker = nonStriker
        nextNonStriker = striker
      }
    }

    if (isOverEnd) {
      const temp = nextStriker
      nextStriker = nextNonStriker
      nextNonStriker = temp
      setBowler('')
    }

    setStriker(nextStriker)
    setNonStriker(nextNonStriker)

    if (updatedInnings.status === 'Completed') {
      setStriker('')
      setNonStriker('')
      setBowler('')
      setCurrentInnings(null)
      setDeliveries([])
      setBattingOrder([])

      const refreshedInnings = await supabase
        .from('innings')
        .select('*')
        .eq('match_id', selectedMatch)
        .order('innings_number')

      if (!refreshedInnings.error) {
        setInningsList(refreshedInnings.data || [])
      }

      if (updatedInnings.innings_number === 1) {
        setMessage('First innings completed! Start the second innings.')
      } else {
        setMessage(
          inningsCompletionMessage ||
          'Second innings completed! Calculating match result...'
        )
        setTimeout(() => finishMatch(), 300)
      }
    } else {
      setMessage(
        isWicket
          ? 'Wicket saved! Next batter selected automatically.'
          : 'Ball saved successfully!'
      )
    }

    setSaving(false)
  }

  // Ball buttons: Run Out par pehle "kaun out hua" poocho
  const handleBallButton = (value) => {
    if (value === 'W' && wicketType === 'Run Out') {
      if (!striker || !nonStriker || !bowler) {
        setMessage('Select striker, non-striker and bowler first.')
        return
      }
      setRunOutPicker(true)
      return
    }

    setRunOutPicker(false)
    recordBall(value)
  }

  const confirmRunOut = async (outPlayerId) => {
    setRunOutPicker(false)
    await recordBall('W', outPlayerId)
  }

  // =====================================================================
  // SUPER OVER
  // 1 over | saare players available | 2 wicket = all out
  // Sab data alag super_over_* tables me jata hai.
  // =====================================================================
  const getSoStats = inningsId => {
    const balls = soDeliveries.filter(ball => ball.innings_id === inningsId)
    const legal = balls.filter(ball => ball.is_legal_ball).length

    return {
      balls,
      runs: balls.reduce(
        (sum, ball) => sum + Number(ball.runs_scored || 0) + Number(ball.extra_runs || 0), 0
      ),
      wickets: balls.filter(ball => ball.is_wicket).length,
      extras: balls.reduce((sum, ball) => sum + Number(ball.extra_runs || 0), 0),
      legalBalls: legal,
      overs: `${Math.floor(legal / 6)}.${legal % 6}`
    }
  }

  const getSoBatterLine = (balls, playerId) => {
    const own = balls.filter(ball => ball.striker_id === playerId)
    const runs = own.reduce((sum, ball) => sum + Number(ball.runs_scored || 0), 0)
    const faced = own.filter(ball =>
      !['wide', 'no ball', 'noball'].includes(String(ball.extra_type || '').toLowerCase())
    ).length
    return { runs, faced }
  }

  // Super Over me kaun pehle batting karega aur kaun bowling
  const getSoInningsTeams = () => {
    if (!soLatestRound) return null

    if (soRoundInnings.length === 1) {
      const first = soRoundInnings[0]
      return { batting: first.bowling_team_id, bowling: first.batting_team_id }
    }

    let batting = null

    if (soLatestRound.round_number === 1) {
      // Main match me jisne 2nd batting ki thi, wo Super Over me pehle batting karegi
      batting = inningsList.find(item => Number(item.innings_number) === 2)?.batting_team_id
    } else {
      // Next round me order ulta
      const previousRound = soRounds[soRounds.length - 2]
      const previousFirst = soInnings.find(
        item => item.round_id === previousRound?.id && item.innings_number === 1
      )
      batting = previousFirst?.bowling_team_id
    }

    batting = batting || soLatestRound.team1_id
    const bowling = batting === soLatestRound.team1_id
      ? soLatestRound.team2_id
      : soLatestRound.team1_id

    return { batting, bowling }
  }

  const startSuperOverRound = async () => {
    if (!matchData || soSaving) return

    setSoSaving(true)
    setSoMessage('Starting Super Over...')

    const { data, error } = await supabase.rpc('admin_start_super_over', {
      p_token: adminToken,
      p_match_id: selectedMatch
    })

    if (error) {
      setSoMessage(`Could not start Super Over: ${error.message}`)
      setSoSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      handleLogout()
      setSoSaving(false)
      return
    }

    if (data?.status !== 'success' && data?.status !== 'round_in_progress') {
      setSoMessage(`Could not start Super Over: ${data?.status || 'Unknown error'}`)
      setSoSaving(false)
      return
    }

    await loadSuperOver(selectedMatch, true)
    setSoMessage('Super Over started! Ab first Super Over innings start karo.')
    setSoSaving(false)
  }

  // Ab koi player pehle se select nahi karna padta: dono teams ke saare players available rehte hain.
  const startSuperOverInnings = async () => {
    if (!soLatestRound || soSaving) return

    const teamsForInnings = getSoInningsTeams()

    if (!teamsForInnings) {
      setSoMessage('Super Over round not found.')
      return
    }

    const battingList = teamPlayers(teamsForInnings.batting)
    const bowlingList = teamPlayers(teamsForInnings.bowling)

    if (battingList.length < 2 || bowlingList.length < 1) {
      setSoMessage('Players must be registered for both teams first.')
      return
    }

    const inningsNumber = soRoundInnings.length + 1

    setSoSaving(true)
    setSoMessage('Starting Super Over innings...')

    const { data, error } = await supabase.rpc('admin_start_super_over_innings', {
      p_token: adminToken,
      p_round_id: soLatestRound.id,
      p_innings_number: inningsNumber,
      p_batting_team_id: teamsForInnings.batting,
      p_bowling_team_id: teamsForInnings.bowling,
      // Saare batting team players; bowler baad me dropdown se select hoga
      p_batter_ids: battingList.map(p => p.id),
      p_bowler_id: bowlingList[0].id
    })

    if (error) {
      setSoMessage(error.message)
      setSoSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      handleLogout()
      setSoSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setSoMessage(data?.status || 'Could not start Super Over innings.')
      setSoSaving(false)
      return
    }

    await loadSuperOver(selectedMatch, true)

    // Default: batting order ke pehle 2 players striker / non-striker, bowler khud select karo
    setSoStriker(battingList[0]?.id || '')
    setSoNonStriker(battingList[1]?.id || '')
    setSoBowler('')
    setSoEditingBall(null)

    setSoMessage(
      inningsNumber === 2
        ? `Second Super Over innings started! ${teamName(teamsForInnings.batting)} need ${data.target_runs} runs to win. Bowler select karo.`
        : 'First Super Over innings started! Bowler select karo.'
    )
    setSoSaving(false)
  }

  // Super Over result nikalo; winner mile to match Completed + points table update
  const finishSuperOverRound = async (roundId) => {
    setSoMessage('Calculating Super Over result...')

    const { data, error } = await supabase.rpc('admin_finish_super_over_round', {
      p_token: adminToken,
      p_round_id: roundId
    })

    if (error) {
      setSoMessage(`Could not finish Super Over: ${error.message}`)
      return
    }

    if (data?.status === 'unauthorized') {
      handleLogout()
      return
    }

    if (data?.status !== 'success' && data?.status !== 'already_finished') {
      setSoMessage(`Could not finish Super Over: ${data?.status || 'Unknown error'}`)
      return
    }

    await loadSuperOver(selectedMatch)

    const { data: updatedMatches } = await supabase
      .from('matches').select('*').order('match_number')
    if (updatedMatches) setMatches(updatedMatches)

    await loadMatchResult(selectedMatch)

    if (data?.tied) {
      setSoMessage('Super Over tied! Select how to decide the match.')
    } else {
      setSoMessage(`Super Over completed! Winner: ${teamName(data?.winner_team_id)}. Points table updated.`)
    }
  }

  const finishSuperOverManually = async () => {
    if (!soLatestRound || soSaving) return
    setSoSaving(true)
    await finishSuperOverRound(soLatestRound.id)
    setSoSaving(false)
  }

  const decideSuperOverTie = async () => {
    if (!soLatestRound || soSaving) return

    setSoSaving(true)
    setSoMessage('Saving decision...')

    const { data, error } = await supabase.rpc('admin_decide_super_over_tie', {
      p_token: adminToken,
      p_round_id: soLatestRound.id,
      p_decision: soTieChoice
    })

    if (error) {
      setSoMessage(`Could not save decision: ${error.message}`)
      setSoSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      handleLogout()
      setSoSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setSoMessage(`Could not save decision: ${data?.status || 'Unknown error'}`)
      setSoSaving(false)
      return
    }

    await loadSuperOver(selectedMatch)

    if (data.match_completed) {
      const { data: updatedMatches } = await supabase
        .from('matches').select('*').order('match_number')
      if (updatedMatches) setMatches(updatedMatches)
      await loadMatchResult(selectedMatch)
      setSoMessage('Match tied - 1 point each. Points table updated.')
    } else {
      setSoMessage('Another Super Over selected. Press START NEXT SUPER OVER.')
    }

    setSoSaving(false)
  }

  // Super Over me batter select karte waqt "previously OUT" player par confirm poocho
  const soSelectBatter = (role, playerId) => {
    if (playerId && soLiveInnings) {
      const outIds = soDeliveries
        .filter(ball => ball.innings_id === soLiveInnings.id && ball.is_wicket && getDismissedId(ball))
        .map(getDismissedId)

      if (outIds.includes(playerId)) {
        const player = players.find(p => p.id === playerId)
        const confirmed = window.confirm(
          `${player?.name || 'This player'} was previously given OUT. Has the umpire overturned the decision, allowing this player to bat again?`
        )
        if (!confirmed) return
      }
    }

    if (role === 'striker') setSoStriker(playerId)
    else setSoNonStriker(playerId)
  }

  // SUPER OVER BALL RECORD (normal match ke saare buttons ke saath)
  const recordSuperOverBall = async (type, outPlayerId = null) => {
    if (!soLiveInnings || soSaving) return

    if (!soStriker || !soNonStriker || !soBowler) {
      setSoMessage('Select striker, non-striker and bowler first.')
      return
    }

    if (soStriker === soNonStriker) {
      setSoMessage('Striker and non-striker must be different.')
      return
    }

    let runs = 0
    let extraType = null
    let extraRuns = 0
    let isWicket = false
    let selectedWicketType = null
    let dismissedId = null

    if (['0', '1', '2', '3', '4', '6'].includes(type)) {
      runs = Number(type)
    } else if (type === 'WD') {
      extraType = 'Wide'
      extraRuns = 1
    } else if (type === 'NB' || /^NB[1-6]$/.test(type)) {
      // NB = 1 no-ball extra; NB1-NB6 add batter runs on top of that extra.
      extraType = 'No Ball'
      extraRuns = 1
      runs = type === 'NB' ? 0 : Number(type.slice(2))
    } else if (type === 'D1' || type === 'D2') {
      // Team declared runs: batter score nahi badhega (Bye extra type se save hota hai).
      extraType = 'Bye'
      extraRuns = type === 'D1' ? 1 : 2
    } else if (type === 'BD1' || type === 'BD2') {
      // Batter Declared: runs batter ke score aur team total me jayenge, strike change nahi hogi.
      runs = type === 'BD1' ? 1 : 2
    } else if (type === 'W') {
      isWicket = true
      selectedWicketType = soWicketType
      dismissedId = outPlayerId === soNonStriker ? soNonStriker : soStriker
    }

    setSoSaving(true)
    setSoMessage('Saving delivery...')

    const { data, error } = await supabase.rpc('admin_record_super_over_delivery', {
      p_token: adminToken,
      p_innings_id: soLiveInnings.id,
      p_striker_id: soStriker,
      p_non_striker_id: soNonStriker,
      p_bowler_id: soBowler,
      p_runs_scored: runs,
      p_extra_type: extraType,
      p_extra_runs: extraRuns,
      p_is_wicket: isWicket,
      p_wicket_type: selectedWicketType,
      p_commentary: type === 'W' ? `Wicket - ${soWicketType}` : type,
      p_dismissed_player_id: dismissedId
    })

    if (error) {
      setSoMessage(error.message)
      setSoSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      setSoMessage('Admin session expired. Login again.')
      handleLogout()
      setSoSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setSoMessage(data?.status || 'Could not save delivery.')
      setSoSaving(false)
      return
    }

    const [ballResult, inningsResult] = await Promise.all([
      supabase.from('super_over_deliveries')
        .select('*')
        .eq('innings_id', soLiveInnings.id)
        .order('created_at'),
      supabase.from('super_over_innings')
        .select('*')
        .eq('id', soLiveInnings.id)
        .single()
    ])

    if (ballResult.error || inningsResult.error) {
      setSoMessage(ballResult.error?.message || inningsResult.error?.message)
      setSoSaving(false)
      return
    }

    const newBalls = ballResult.data || []
    const updatedInnings = inningsResult.data

    setSoDeliveries(previous => [
      ...previous.filter(ball => ball.innings_id !== soLiveInnings.id),
      ...newBalls
    ])
    setSoInnings(previous =>
      previous.map(item => item.id === updatedInnings.id ? updatedInnings : item)
    )

    let nextStriker = soStriker
    let nextNonStriker = soNonStriker

    if (isWicket) {
      const outIds = [
        ...new Set(
          newBalls
            .filter(ball => ball.is_wicket && getDismissedId(ball))
            .map(getDismissedId)
        )
      ]

      // Batting team ke saare players (batting order me) se agla batter chuno
      const orderedPlayers = teamPlayers(soLiveInnings.batting_team_id)

      // Out hone wale ka crease khali; doosra batter jagah par
      const survivorId = dismissedId === soStriker ? soNonStriker : soStriker

      const dismissedIndex = orderedPlayers.findIndex(player => player.id === dismissedId)

      const candidates = dismissedIndex >= 0
        ? [
            ...orderedPlayers.slice(dismissedIndex + 1),
            ...orderedPlayers.slice(0, dismissedIndex)
          ]
        : orderedPlayers

      const newBatterId = candidates.find(
        player => !outIds.includes(player.id) && player.id !== survivorId
      )?.id || ''

      if (dismissedId === soStriker) {
        nextStriker = newBatterId
        nextNonStriker = survivorId
      } else {
        nextStriker = survivorId
        nextNonStriker = newBatterId
      }
    } else {
      // D1 / D2 aur BD1 / BD2 par strike change nahi hoti.
      const isDeclaredRuns = ['D1', 'D2', 'BD1', 'BD2'].includes(type)
      const crossingRuns = isDeclaredRuns ? 0 : runs +
        (extraType === 'Bye' || extraType === 'Leg Bye' ? extraRuns : 0)

      if (crossingRuns % 2 === 1) {
        nextStriker = soNonStriker
        nextNonStriker = soStriker
      }
    }

    if (updatedInnings.status === 'Completed') {
      setSoStriker('')
      setSoNonStriker('')
      setSoBowler('')

      if (updatedInnings.innings_number === 1) {
        setSoMessage('First Super Over innings completed! Start the second innings.')
      } else {
        await finishSuperOverRound(updatedInnings.round_id)
      }
    } else {
      setSoStriker(nextStriker)
      setSoNonStriker(nextNonStriker)
      setSoMessage(isWicket ? 'Wicket saved! Next batter selected automatically.' : 'Ball saved successfully!')
    }

    setSoSaving(false)
  }

  const handleSoBallButton = (value) => {
    if (value === 'W' && soWicketType === 'Run Out') {
      if (!soStriker || !soNonStriker || !soBowler) {
        setSoMessage('Select striker, non-striker and bowler first.')
        return
      }
      setSoRunOutPicker(true)
      return
    }

    setSoRunOutPicker(false)
    recordSuperOverBall(value)
  }

  const confirmSoRunOut = async (outPlayerId) => {
    setSoRunOutPicker(false)
    await recordSuperOverBall('W', outPlayerId)
  }

  // SUPER OVER RESTART: sirf is match ka Super Over data clear hota hai (normal innings / deliveries safe)
  const restartSuperOver = async () => {
    if (!matchData || soRounds.length === 0 || soSaving) return

    const confirmed = window.confirm(
      `Restart Super Over for Match ${matchData.match_number}? All Super Over rounds, innings and deliveries of this match will be cleared and the match will return to "Super Over required". Normal match scoring will not be affected.`
    )
    if (!confirmed) return

    const wasCompleted = matchData.status === 'Completed' || Boolean(matchResult?.winner_team_id)

    setSoSaving(true)
    setSoMessage('RESTART SUPER OVER IN PROGRESS...')

    const { data, error } = await supabase.rpc('admin_restart_super_over', {
      p_token: adminToken,
      p_match_id: selectedMatch
    })

    if (error) {
      setSoMessage(`Could not restart Super Over: ${error.message}`)
      setSoSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      handleLogout()
      setSoSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setSoMessage(`Could not restart Super Over: ${data?.status || 'Unknown error'}`)
      setSoSaving(false)
      return
    }

    setSoStriker('')
    setSoNonStriker('')
    setSoBowler('')
    setSoRunOutPicker(false)
    setSoEditingBall(null)
    setSoEditMessage('')

    await loadSuperOver(selectedMatch)

    const { data: updatedMatches } = await supabase
      .from('matches').select('*').order('match_number')
    if (updatedMatches) setMatches(updatedMatches)

    await loadMatchResult(selectedMatch)

    // Match pehle Super Over se complete ho chuka tha to points table dobara calculate karo
    if (wasCompleted) {
      const { data: pointsData, error: pointsError } = await supabase.rpc(
        'admin_recalculate_points_table', { p_token: adminToken }
      )

      if (pointsError || pointsData?.status !== 'success') {
        setSoMessage(`Super Over restarted, but points table update failed: ${pointsError?.message || pointsData?.status || 'Unknown error'}`)
        setSoSaving(false)
        return
      }
    }

    setSoMessage('Super Over restarted. Press START SUPER OVER to begin again.')
    setSoSaving(false)
  }

  // SUPER OVER EDIT BALL
  const startSoEditBall = ball => {
    setSoEditingBall(ball)
    setSoEditRuns(String(ball.runs_scored || 0))
    setSoEditExtraType(ball.extra_type || '')
    setSoEditExtraRuns(String(ball.extra_runs || 0))
    setSoEditIsWicket(Boolean(ball.is_wicket))
    setSoEditWicketType(ball.wicket_type || 'Bowled')
    setSoEditMessage('')
  }

  const cancelSoEditBall = () => {
    setSoEditingBall(null)
    setSoEditMessage('')
  }

  const saveSoEditedBall = async () => {
    if (!soEditingBall || soSaving) return

    const runs = Number(soEditRuns)
    const extraRuns = Number(soEditExtraRuns)

    if (!Number.isInteger(runs) || !Number.isInteger(extraRuns) ||
      runs < 0 || extraRuns < 0) {
      setSoEditMessage('Runs must be zero or a positive whole number.')
      return
    }

    if (['Wide', 'No Ball'].includes(soEditExtraType) && extraRuns < 1) {
      setSoEditMessage('Wide and No Ball must have at least 1 extra run.')
      return
    }

    setSoSaving(true)
    setSoEditMessage('Updating ball...')

    const commentary = soEditIsWicket
      ? `Wicket - ${soEditWicketType}`
      : soEditExtraType ? `${soEditExtraType}` : String(runs)

    const { data, error } = await supabase.rpc('admin_edit_super_over_delivery', {
      p_token: adminToken,
      p_delivery_id: soEditingBall.id,
      p_runs_scored: runs,
      p_extra_type: soEditExtraType || null,
      p_extra_runs: extraRuns,
      p_is_wicket: soEditIsWicket,
      p_wicket_type: soEditIsWicket ? soEditWicketType : null,
      p_commentary: commentary
    })

    if (error) {
      setSoEditMessage(error.message)
      setSoSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      setSoEditMessage('Admin session expired. Login again.')
      handleLogout()
      setSoSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setSoEditMessage(data?.status || 'Could not update ball.')
      setSoSaving(false)
      return
    }

    await loadSuperOver(selectedMatch)

    setSoEditingBall(null)
    setSoEditMessage('')
    setSoMessage('Super Over ball updated successfully!')
    setSoSaving(false)
  }

  // EDIT BALL
  const startEditBall = ball => {
    setEditingBall(ball)
    setEditRuns(String(ball.runs_scored || 0))
    setEditExtraType(ball.extra_type || '')
    setEditExtraRuns(String(ball.extra_runs || 0))
    setEditIsWicket(Boolean(ball.is_wicket))
    setEditWicketType(ball.wicket_type || 'Bowled')
    setEditMessage('')
  }

  const cancelEditBall = () => {
    setEditingBall(null)
    setEditMessage('')
  }

  const saveEditedBall = async () => {
    if (!editingBall || saving) return

    const runs = Number(editRuns)
    const extraRuns = Number(editExtraRuns)

    if (!Number.isInteger(runs) || !Number.isInteger(extraRuns) ||
      runs < 0 || extraRuns < 0) {
      setEditMessage('Runs must be zero or a positive whole number.')
      return
    }

    if (['Wide', 'No Ball'].includes(editExtraType) && extraRuns < 1) {
      setEditMessage('Wide and No Ball must have at least 1 extra run.')
      return
    }

    setSaving(true)
    setEditMessage('Updating ball...')

    const commentary = editIsWicket
      ? `Wicket - ${editWicketType}`
      : editExtraType ? `${editExtraType}` : String(runs)

    const { data, error } = await supabase.rpc('admin_edit_delivery', {
      p_token: adminToken,
      p_delivery_id: editingBall.id,
      p_runs_scored: runs,
      p_extra_type: editExtraType || null,
      p_extra_runs: extraRuns,
      p_is_wicket: editIsWicket,
      p_wicket_type: editIsWicket ? editWicketType : null,
      p_commentary: commentary
    })

    if (error) {
      setEditMessage(error.message)
      setSaving(false)
      return
    }

    if (data?.status === 'unauthorized') {
      setEditMessage('Admin session expired. Login again.')
      handleLogout()
      setSaving(false)
      return
    }

    if (data?.status !== 'success') {
      setEditMessage(data?.status || 'Could not update ball.')
      setSaving(false)
      return
    }

    const [ballResult, inningsResult] = await Promise.all([
      supabase.from('deliveries')
        .select('*')
        .eq('innings_id', currentInnings.id)
        .order('created_at'),
      supabase.from('innings')
        .select('*')
        .eq('id', currentInnings.id)
        .single()
    ])

    if (ballResult.error) {
      setEditMessage(ballResult.error.message)
    } else {
      setDeliveries(ballResult.data || [])
    }

    if (inningsResult.error) {
      setEditMessage(inningsResult.error.message)
    } else {
      setCurrentInnings(inningsResult.data)
      setInningsList(previous =>
        previous.map(item => item.id === inningsResult.data.id
          ? inningsResult.data : item)
      )
    }

    if (!ballResult.error && !inningsResult.error) {
      setEditingBall(null)
      setEditMessage('')
      setMessage('Ball updated successfully!')
    }

    setSaving(false)
  }

  useEffect(() => {
    if (!currentInnings) return
    savePlayerSelections(currentInnings.id, striker, nonStriker, bowler)
  }, [currentInnings, striker, nonStriker, bowler])

  // Admin ke selected players ko DB me save karo, taaki public page me same dikhe
  useEffect(() => {
    if (!adminToken || !currentInnings) return
    if (currentInnings.status !== 'Live') return
    if (!striker && !nonStriker && !bowler) return
    if (striker && striker === nonStriker) return

    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc('admin_set_current_players', {
        p_token: adminToken,
        p_innings_id: currentInnings.id,
        p_striker_id: striker || null,
        p_non_striker_id: nonStriker || null,
        p_bowler_id: bowler || null
      })

      if (error) console.error('Current players save error:', error.message)
      else if (data?.status !== 'success') console.warn('Current players not saved:', data?.status)
    }, 300)

    return () => clearTimeout(timer)
  }, [adminToken, currentInnings?.id, currentInnings?.status, striker, nonStriker, bowler])

  // Super Over ke selected players ko bhi DB me save karo (public live score ke liye)
  useEffect(() => {
    if (!adminToken || !soLiveInnings) return
    if (!soStriker && !soNonStriker && !soBowler) return
    if (soStriker && soStriker === soNonStriker) return

    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc('admin_set_super_over_current_players', {
        p_token: adminToken,
        p_innings_id: soLiveInnings.id,
        p_striker_id: soStriker || null,
        p_non_striker_id: soNonStriker || null,
        p_bowler_id: soBowler || null
      })

      if (error) console.error('Super Over current players save error:', error.message)
      else if (data?.status !== 'success') console.warn('Super Over current players not saved:', data?.status)
    }, 300)

    return () => clearTimeout(timer)
  }, [adminToken, soLiveInnings?.id, soStriker, soNonStriker, soBowler])

  useEffect(() => {
    const existingMatchAward = playerAwards.find(
      award => award.award_type === 'Man of the Match' && award.match_id === selectedMatch
    )
    setAwardPlayerId(existingMatchAward?.player_id || '')
  }, [selectedMatch, playerAwards])

  useEffect(() => {
    const existingSeriesAward = playerAwards.find(
      award => award.award_type === 'Man of the Series'
    )
    setSeriesPlayerId(existingSeriesAward?.player_id || '')
  }, [playerAwards])

  const savePlayerAward = async (awardType, playerId, matchId = null) => {
    if (!playerId || saving) return
    setSaving(true)
    setAwardMessage('Saving award...')
    const { data, error } = await supabase.rpc('admin_save_player_award', {
      p_token: adminToken,
      p_award_type: awardType,
      p_player_id: playerId,
      p_match_id: matchId
    })
    if (error) {
      setAwardMessage(error.message)
      setSaving(false)
      return
    }
    if (data?.status !== 'success') {
      setAwardMessage(`Could not save award: ${data?.status || 'Unknown error'}`)
      setSaving(false)
      return
    }
    const { data: awards, error: awardsError } = await supabase
      .from('player_awards').select('*')
    if (!awardsError) setPlayerAwards(awards || [])
    setAwardMessage(`${awardType} saved successfully.`)
    setSaving(false)
  }

  const nonCancelledMatches = matches.filter(m =>
    String(m.status || '').toLowerCase() !== 'cancelled'
  )
  const completedForSeries = nonCancelledMatches.filter(m =>
    ['completed', 'complete', 'finished', 'abandoned'].includes(String(m.status || '').toLowerCase()) ||
    playerAwards.some(a => a.award_type === 'Man of the Match' && a.match_id === m.id) &&
    inningsList.some(i => i.match_id === m.id && i.status === 'Completed')
  )
  const isTournamentComplete = nonCancelledMatches.length > 0 &&
    completedForSeries.length === nonCancelledMatches.length

  const overallPlayerStats = players.map(player => {
    const playerDeliveries = allTournamentDeliveries.filter(d =>
      d.striker_id === player.id || d.bowler_id === player.id || d.dismissed_player_id === player.id
    )
    const runs = allTournamentDeliveries.filter(d => d.striker_id === player.id)
      .reduce((sum, d) => sum + Number(d.runs_scored || 0), 0)
    const wickets = allTournamentDeliveries.filter(d =>
      d.bowler_id === player.id && d.is_wicket &&
      !['Run Out', 'Retired Out'].includes(d.wicket_type)
    ).length
    const matchIds = new Set(playerDeliveries.map(d => {
      const inning = allTournamentInnings.find(i => i.id === d.innings_id)
      return inning?.match_id
    }).filter(Boolean))
    const ballsFaced = allTournamentDeliveries.filter(d =>
      d.striker_id === player.id &&
      !['wide', 'no ball', 'noball'].includes(String(d.extra_type || '').toLowerCase())
    ).length
    const legalBallsBowled = allTournamentDeliveries.filter(d => d.bowler_id === player.id && d.is_legal_ball).length
    const conceded = allTournamentDeliveries.filter(d => d.bowler_id === player.id)
      .reduce((sum, d) => sum + Number(d.runs_scored || 0) + (['Bye', 'Leg Bye'].includes(d.extra_type) ? 0 : Number(d.extra_runs || 0)), 0)
    return {
      ...player,
      matchesPlayed: matchIds.size,
      runs,
      wickets,
      ballsFaced,
      ballsBowled: legalBallsBowled,
      strikeRate: ballsFaced ? (runs * 100 / ballsFaced).toFixed(2) : '0.00',
      oversBowled: `${Math.floor(legalBallsBowled / 6)}.${legalBallsBowled % 6}`,
      economy: legalBallsBowled ? (conceded * 6 / legalBallsBowled).toFixed(2) : '0.00'
    }
  })

  // SORTABLE OVERALL PLAYER STATISTICS
  const statsColumns = [
    { key: 'name', label: 'Player', align: 'left' },
    { key: 'matchesPlayed', label: 'Mat' },
    { key: 'runs', label: 'Runs' },
    { key: 'wickets', label: 'Wkts' },
    { key: 'ballsFaced', label: 'Balls' },
    { key: 'strikeRate', label: 'SR' },
    { key: 'oversBowled', label: 'Overs' },
    { key: 'economy', label: 'Econ' }
  ]

  // Jin players ne batting / bowling ki hi nahi (SR / Econ 0.00), unhe null maano
  // taaki wo sort me hamesha sabse neeche rahein.
  const getStatSortValue = (player, key) => {
    switch (key) {
      case 'name': return player.name.toLowerCase()
      case 'strikeRate': return player.ballsFaced > 0 ? Number(player.strikeRate) : null
      case 'economy': return player.ballsBowled > 0 ? Number(player.economy) : null
      case 'oversBowled': return player.ballsBowled
      default: return Number(player[key] || 0)
    }
  }

  const handleStatsSort = key => {
    setStatsSort(previous => {
      if (previous.key === key) {
        return { key, dir: previous.dir === 'desc' ? 'asc' : 'desc' }
      }
      // Econ aur Name me kam / A-Z behtar hota hai, baaki sab me zyada behtar
      return { key, dir: key === 'economy' || key === 'name' ? 'asc' : 'desc' }
    })
  }

  const sortedPlayerStats = [...overallPlayerStats].sort((a, b) => {
    const valueA = getStatSortValue(a, statsSort.key)
    const valueB = getStatSortValue(b, statsSort.key)

    if (valueA === null && valueB !== null) return 1
    if (valueB === null && valueA !== null) return -1

    if (valueA !== valueB && valueA !== null) {
      const comparison = typeof valueA === 'string'
        ? valueA.localeCompare(valueB)
        : valueA - valueB
      return statsSort.dir === 'asc' ? comparison : -comparison
    }

    return b.runs - a.runs || b.wickets - a.wickets || a.name.localeCompare(b.name)
  })

  const getStatMedal = (player, index) => {
    if (index > 2 || statsSort.key === 'name') return ''
    const value = getStatSortValue(player, statsSort.key)
    if (value === null) return ''
    if (statsSort.key !== 'economy' && value <= 0) return ''
    return ['🥇', '🥈', '🥉'][index]
  }

  // LOGIN SCREEN
  if (!adminToken) {
    return (
      <div className="admin-page">
        <header className="header">
          <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
          <p>ADMIN LOGIN</p>
        </header>

        <main className="container">
          <section className="teams-section">
            <h2>🔐 Admin Login</h2>
            <form onSubmit={handleLogin}>
              <label>Admin Name</label>
              <input
                value={adminName}
                onChange={e => setAdminName(e.target.value)}
                placeholder="Enter Admin Name"
                disabled={loading || lockSeconds > 0}
              />

              <label>Admin Code (4 Digits)</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={adminCode}
                onChange={e => setAdminCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Enter 4 digit code"
                disabled={loading || lockSeconds > 0}
              />

              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter Password"
                disabled={loading || lockSeconds > 0}
              />

              {loginError && <p style={{ color: 'red' }}>{loginError}</p>}
              {lockSeconds > 0 && (
                <p style={{ color: 'red' }}>Try again in {lockSeconds} seconds.</p>
              )}

              <button className="admin-button" type="submit" disabled={loading || lockSeconds > 0}>
                {loading ? 'Checking...' : 'LOGIN'}
              </button>
            </form>
          </section>
        </main>

        <SupportFooter />
      </div>
    )
  }

  if (!dataReady) {
    return (
      <div className="admin-page">
        <header className="header">
          <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
          <p>CRICKET SCORING ADMIN PANEL</p>
        </header>
        <main className="container">
          <section className="teams-section">
            <h2>{message || 'Loading tournament data...'}</h2>
          </section>
        </main>
        <SupportFooter />
      </div>
    )
  }

  const firstInnings = inningsList.find(item => Number(item.innings_number) === 1)
  const secondInnings = inningsList.find(item => Number(item.innings_number) === 2)

  const bothInningsCompleted = inningsList.length >= 2 &&
    firstInnings?.status === 'Completed' &&
    secondInnings?.status === 'Completed'

  const matchCompleted = matchData?.status === 'Completed' ||
    (matchResult && !matchResult.is_tied && matchResult.winner_team_id)

  // SUPER OVER DISPLAY VALUES
  const superOverSelected = Boolean(
    matchResult?.is_tied &&
    matchResult?.tie_decision === 'Super Over' &&
    !matchResult?.winner_team_id
  )
  const showSuperOver = superOverSelected || soRounds.length > 0
  const soRoundActive = Boolean(
    soLatestRound && ['Not Started', 'Live'].includes(soLatestRound.status)
  )
  const soNeedsStart = !soRoundActive && (
    soRounds.length === 0
      ? superOverSelected
      : soLatestRound.status === 'Tied' && soLatestRound.tie_decision === 'Another Super Over'
  )
  const soNeedsTieDecision = Boolean(
    soLatestRound && soLatestRound.status === 'Tied' && !soLatestRound.tie_decision
  )
  const soNeedsInnings = soRoundActive && !soLiveInnings && soRoundInnings.length < 2
  const soNeedsFinish = soRoundActive && !soLiveInnings && soRoundInnings.length === 2 &&
    soRoundInnings.every(item => item.status === 'Completed')
  const soTeams = soNeedsInnings ? getSoInningsTeams() : null
  const soLiveStats = soLiveInnings ? getSoStats(soLiveInnings.id) : null

  // Super Over me batting aur bowling team ke SAARE players
  const soBatterPlayers = soLiveInnings ? teamPlayers(soLiveInnings.batting_team_id) : []
  const soBowlingPlayers = soLiveInnings ? teamPlayers(soLiveInnings.bowling_team_id) : []

  const soDismissedIds = soLiveStats
    ? [
        ...new Set(
          soLiveStats.balls
            .filter(ball => ball.is_wicket && getDismissedId(ball))
            .map(getDismissedId)
        )
      ]
    : []
  const soBallsLeft = soLiveStats ? Math.max(0, 6 - soLiveStats.legalBalls) : 0
  const soTargetReached = Boolean(
    soLiveInnings && soLiveInnings.innings_number === 2 &&
    soLiveInnings.target_runs && soLiveStats.runs >= soLiveInnings.target_runs
  )
  const soSortedInnings = [...soInnings].sort((a, b) => {
    const roundA = soRounds.find(round => round.id === a.round_id)?.round_number || 0
    const roundB = soRounds.find(round => round.id === b.round_id)?.round_number || 0
    return roundA - roundB || a.innings_number - b.innings_number
  })

  // Super Over ball history (latest round) - edit ke liye
  const soHistoryRows = soRoundInnings.flatMap(item =>
    soDeliveries
      .filter(ball => ball.innings_id === item.id)
      .map((ball, index) => ({ ...ball, inningsNumber: item.innings_number, displayNumber: index + 1 }))
  )

  // Man of the Match candidates: winner team first, then performance points.
  // One wicket is weighted as 20 points so a major bowling performance
  // is not pushed below a low-scoring batter.
  const selectedMatchInningsIds = new Set(
    allTournamentInnings
      .filter(inning => inning.match_id === selectedMatch)
      .map(inning => inning.id)
  )
  const manOfMatchCandidates = players
    .filter(player => [matchData?.team1_id, matchData?.team2_id].includes(player.team_id))
    .map(player => {
      const playerMatchBalls = allTournamentDeliveries.filter(delivery =>
        selectedMatchInningsIds.has(delivery.innings_id)
      )
      const runs = playerMatchBalls
        .filter(delivery => delivery.striker_id === player.id)
        .reduce((total, delivery) => total + Number(delivery.runs_scored || 0), 0)
      const balls = playerMatchBalls.filter(delivery =>
        delivery.striker_id === player.id &&
        !['wide', 'no ball', 'noball'].includes(String(delivery.extra_type || '').toLowerCase())
      ).length
      const wickets = playerMatchBalls.filter(delivery =>
        delivery.bowler_id === player.id && delivery.is_wicket &&
        !['Run Out', 'Retired Out'].includes(String(delivery.wicket_type || ''))
      ).length
      const boundaryBonus = playerMatchBalls
        .filter(delivery => delivery.striker_id === player.id)
        .reduce((bonus, delivery) => {
          const batterRuns = Number(delivery.runs_scored || 0)
          if (batterRuns === 4) return bonus + 1
          if (batterRuns === 6) return bonus + 2
          return bonus
        }, 0)
      return {
        ...player,
        matchRuns: runs,
        matchBalls: balls,
        matchWickets: wickets,
        awardPoints: runs + boundaryBonus + wickets * 20
      }
    })
    .sort((a, b) => {
      const winnerId = matchResult?.winner_team_id
      const aWinner = winnerId && a.team_id === winnerId ? 1 : 0
      const bWinner = winnerId && b.team_id === winnerId ? 1 : 0
      return bWinner - aWinner || b.awardPoints - a.awardPoints ||
        b.matchRuns - a.matchRuns || b.matchWickets - a.matchWickets
    })

  // DASHBOARD
  return (
    <div className="admin-page">
      <header className="header">
        <h1>🏏 SHIVJYOT CRICKET MANDAL TAWAREWADI</h1>
        <p>CRICKET SCORING ADMIN PANEL</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 10 }}>
          {[
            ['🏏 Live Score', '/shivjyot-cricket-mandal-tawarewadi'],
            ['📅 Schedule', '/shivjyot-cricket-mandal-tawarewadi/schedule'],
            ['👥 Teams', '/shivjyot-cricket-mandal-tawarewadi/teams'],
            ['🏆 Points Table', '/shivjyot-cricket-mandal-tawarewadi/points-table'],
            ['📊 Player Stats', '/shivjyot-cricket-mandal-tawarewadi/player-stats']
          ].map(([label, path]) => (
            <a
              key={path}
              href={path}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-button"
              style={{ padding: '8px 12px', display: 'inline-block', textDecoration: 'none' }}
            >
              {label}
            </a>
          ))}
          <button className="admin-button" onClick={handleLogout}>LOGOUT</button>
        </div>
      </header>

      <main className="container">
        <section className="teams-section">
          <h2>🏏 LIVE SCORING</h2>

          <label>Select Match</label>
          <select
            value={selectedMatch}
            onChange={e => {
              const matchId = e.target.value
              setSelectedMatch(matchId)
              setTiePending(false)
              setMatchResult(null)
              if (matchId) localStorage.setItem('shivjyot_selected_match', matchId)
              else localStorage.removeItem('shivjyot_selected_match')
            }}
            style={{
              height: 42, padding: '8px 12px', fontSize: 14,
              borderRadius: 8, marginBottom: 12
            }}
          >
            <option value="">-- Select Match --</option>
            {matches.map(match => (
              <option key={match.id} value={match.id}>
                Match {match.match_number}: {teamName(match.team1_id)} vs {teamName(match.team2_id)} ({match.status})
              </option>
            ))}
          </select>

          {matchData && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '4px 0 14px' }}>
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => manageSelectedMatch('restart')}
                  disabled={saving}
                  style={{ background: '#d97706', flex: '1 1 180px' }}
                >
                  {saving ? 'PLEASE WAIT...' : '↻ RESTART MATCH'}
                </button>
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => manageSelectedMatch('cancel')}
                  disabled={saving || String(matchData.status || '').toLowerCase() === 'cancelled'}
                  style={{ background: '#dc2626', flex: '1 1 180px' }}
                >
                  CANCEL MATCH
                </button>
              </div>
              {currentInnings ? (
                <>
                  {/* LIVE SCORE DISPLAY - MATCHES THE PUBLIC LIVE SCORE DESIGN */}
                  <div className="public-live-card" style={{ margin: '12px 0 20px', overflow: 'hidden', borderRadius: 17, background: '#fff', border: '1px solid #dbe3ed', boxShadow: '0 7px 22px rgba(15, 23, 42, .08)' }}>
                    <div className="public-live-top" style={{ padding: 17, color: '#fff', background: 'linear-gradient(120deg, #101d36, #1e3a5f)' }}>
                      <h3 style={{ margin: '0 0 7px', color: '#fff', fontSize: 18 }}>{teamName(currentInnings.batting_team_id)} vs {teamName(currentInnings.bowling_team_id)}</h3>
                      <p style={{ margin: 0, color: '#dbeafe', fontSize: 13 }}>
                        Match {matchData.match_number} | {currentInnings.innings_number === 1 ? '1st Innings' : '2nd Innings'}
                      </p>
                    </div>

                    <div style={{
                      background: 'linear-gradient(145deg, #15324f, #1f4d73)',
                      color: 'white', padding: '14px 14px 12px',
                      margin: '0', boxShadow: '0 4px 12px rgba(15, 35, 55, 0.15)'
                    }}>
                      <div style={{
                        display: 'flex', justifyContent: 'space-between',
                        alignItems: 'flex-start', gap: 12, paddingBottom: 12,
                        borderBottom: '1px solid rgba(203, 213, 225, 0.22)',
                        position: 'relative'
                      }}>
                        <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                          <span className={`public-status ${currentInnings.status === 'Completed' ? 'completed' : ''}`} style={{
                            display: 'inline-block', padding: '4px 15px', borderRadius: 20,
                            fontSize: 10, fontWeight: 900,
                            background: currentInnings.status === 'Completed' ? '#e2e8f0' : '#dcfce7',
                            color: currentInnings.status === 'Completed' ? '#475569' : '#166534',
                            position: 'absolute', left: '50%',
                            transform: 'translateX(-50%)', margin: 0, zIndex: 2
                          }}>
                            {currentInnings.status === 'Completed' ? 'INNINGS COMPLETED' : '● LIVE'}
                          </span>
                          <div style={{
                            fontSize: 22, fontWeight: 800, lineHeight: 1.2,
                            marginTop: 8, color: '#ffffff', overflowWrap: 'anywhere'
                          }}>
                            {teamName(currentInnings.batting_team_id)}
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#bfdbfe', marginTop: 3 }}>
                            {currentInnings.innings_number === 1 ? '1st Innings' : '2nd Innings'}
                          </div>
                          {currentInnings.innings_number === 2 && targetRuns > 0 && (
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#bfdbfe', marginTop: 3 }}>
                              Target: {targetRuns}
                            </div>
                          )}
                        </div>

                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontSize: 36, lineHeight: 1.1, fontWeight: 800, color: '#ffffff' }}>
                            {totalRuns}/{totalWickets}
                          </div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#dbeafe', marginTop: 3 }}>
                            ({oversText}/{matchData.total_overs} ov)
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: '#bfdbfe', marginTop: 4 }}>
                            Extras: {extras} | RR: {legalBalls > 0 ? (totalRuns * 6 / legalBalls).toFixed(2) : '0.00'}
                          </div>
                        </div>
                      </div>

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
                        {[
                          { id: striker, player: strikerPlayer, isStriker: true },
                          { id: nonStriker, player: nonStrikerPlayer, isStriker: false }
                        ].filter(batter => batter.id && batter.player).map((batter, index) => {
                          const stats = battingStats.find(player => player.id === batter.id)
                          const runs = stats?.runs || 0
                          const balls = stats?.ballsFaced || 0
                          const strikeRate = balls > 0 ? ((runs / balls) * 100).toFixed(1) : '0.0'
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
                                <span>{batter.player.name}</span>
                                {batter.isStriker && <span style={{ flexShrink: 0, fontSize: 16 }}>🏏</span>}
                              </div>
                              <strong style={{
                                textAlign: 'right', whiteSpace: 'nowrap', fontSize: 16, fontWeight: 800,
                                color: batter.isStriker ? '#86efac' : '#e2e8f0',
                                fontVariantNumeric: 'tabular-nums'
                              }}>
                                {runs} ({balls})
                              </strong>
                              <span style={{
                                textAlign: 'right', fontSize: 13, fontWeight: 700,
                                color: batter.isStriker ? '#86efac' : '#cbd5e1',
                                fontVariantNumeric: 'tabular-nums'
                              }}>
                                {strikeRate}
                              </span>
                            </div>
                          )
                        })}
                        {!strikerPlayer && !nonStrikerPlayer && (
                          <div style={{ textAlign: 'center', padding: 12, color: '#cbd5e1', fontSize: 13 }}>
                            Select striker and non-striker below.
                          </div>
                        )}
                      </div>

                      {currentBowlerStats && (
                        <div style={{
                          marginTop: 10, paddingTop: 10,
                          borderTop: '1px solid rgba(203, 213, 225, 0.22)',
                          textAlign: 'center', color: '#cbd5e1', fontSize: 14, lineHeight: 1.6
                        }}>
                          Bowler:{' '}
                          <strong style={{ color: '#ffffff', fontSize: 15 }}>{currentBowlerStats.name}</strong>{' '}
                          <strong style={{ color: '#86efac', fontSize: 15, whiteSpace: 'nowrap' }}>
                            {currentBowlerStats.runs}-{currentBowlerStats.wickets} ({currentBowlerStats.overs})
                          </strong>
                        </div>
                      )}

                      {currentInnings.innings_number === 2 && targetRuns > 0 && (
                        <div style={{
                          marginTop: 10, textAlign: 'center', color: '#86efac',
                          fontSize: 15, fontWeight: 800, lineHeight: 1.5
                        }}>
                          {!targetReached
                            ? `${requiredRuns} ${requiredRuns === 1 ? 'run' : 'runs'} needed in ${remainingBalls} ${remainingBalls === 1 ? 'ball' : 'balls'}`
                            : 'TARGET ACHIEVED!'}
                        </div>
                      )}

                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(203, 213, 225, 0.22)' }}>
                        <div style={{ color: '#ffffff', fontSize: 12, fontWeight: 900, marginBottom: 10, textAlign: 'left' }}>
                          LAST 15 BALLS
                        </div>
                        <div className="public-ball-list">
                          {ballHistory.slice(-15).map((ball, index) => {
                            const isWicket = ball.is_wicket
                            const isExtra = Boolean(ball.extra_type)
                            const isBoundary = Number(ball.runs_scored) === 4 || Number(ball.runs_scored) === 6
                            return (
                              <div
                                key={ball.id || index}
                                className={`public-ball ${isWicket ? 'wicket' : isExtra ? 'extra' : isBoundary ? 'boundary' : ''}`}
                                title={ball.commentary || ''}
                              >
                                {ball.label}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>


                  {/* PLAYER SELECTIONS */}
                  <div className="player-selection-grid">
                    <div className="player-selection-field">
                      <label className="player-role-label striker-role-label">🏏 STRIKER</label>
                      <select
                        value={striker}
                        onChange={e => selectBatter('striker', e.target.value)}
                        className="player-role-select striker-role-select"
                      >
                        <option value="">Select Striker</option>
                        {battingPlayers.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.jersey_number ? `(#${p.jersey_number})` : ''}
                            {dismissedPlayerIds.includes(p.id) ? ' (Previously OUT)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="player-selection-field">
                      <label className="player-role-label non-striker-role-label">👤 NON-STRIKER</label>
                      <select
                        value={nonStriker}
                        onChange={e => selectBatter('nonStriker', e.target.value)}
                        className="player-role-select non-striker-role-select"
                      >
                        <option value="">Select Non-Striker</option>
                        {battingPlayers.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.jersey_number ? `(#${p.jersey_number})` : ''}
                            {dismissedPlayerIds.includes(p.id) ? ' (Previously OUT)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="player-selection-field">
                      <label className="player-role-label bowler-role-label">🎯 BOWLER</label>
                      <select
                        value={bowler}
                        onChange={e => setBowler(e.target.value)}
                        className="player-role-select bowler-role-select"
                      >
                        <option value="">Select Bowler</option>
                        {bowlingPlayers.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.jersey_number ? `(#${p.jersey_number})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="player-selection-field">
                      <label className="player-role-label wicket-role-label">⚡ WICKET TYPE</label>
                      <select
                        value={wicketType}
                        onChange={e => {
                          setWicketType(e.target.value)
                          setRunOutPicker(false)
                        }}
                        className="player-role-select wicket-role-select"
                      >
                        {[
                          'Bowled', 'Caught', 'LBW', 'Run Out',
                          'Stumped', 'Hit Wicket', 'Retired Out'
                        ].map(type => <option key={type} value={type}>{type}</option>)}
                      </select>
                    </div>
                  </div>

                  <h3 style={{ marginTop: 18, marginBottom: 10, fontSize: 18, color: '#10243a' }}>
                    Update Ball
                  </h3>

                  <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10
                  }}>
                    {['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB', 'NB1', 'NB2', 'NB3', 'NB4', 'NB6', 'D1', 'D2', 'BD1', 'BD2'].map(value => (
                      <button
                        key={value}
                        className="admin-button"
                        disabled={
                          saving || targetReached ||
                          currentInnings.status !== 'Live' ||
                          legalBalls >= matchData.total_overs * 6 ||
                          totalWickets >= 10
                        }
                        onClick={() => handleBallButton(value)}
                        style={{
                          minHeight: 48, fontSize: 19, borderRadius: 9,
                          background: value === 'W' ? '#dc2626'
                            : value === 'WD' || value.startsWith('NB') ? '#d97706'
                            : undefined
                        }}
                      >
                        {value}
                      </button>
                    ))}
                  </div>

                  {/* RUN OUT: KAUN OUT HUA? */}
                  {runOutPicker && (
                    <div style={{
                      marginTop: 14, padding: 14, borderRadius: 10,
                      background: '#fff7ed', border: '2px solid #f59e0b'
                    }}>
                      <h4 style={{ margin: '0 0 10px', color: '#92400e' }}>
                        🏃 Run Out: kaun out hua?
                      </h4>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <button
                          type="button"
                          className="admin-button"
                          disabled={saving}
                          onClick={() => confirmRunOut(striker)}
                          style={{ background: '#dc2626', minHeight: 56 }}
                        >
                          {strikerPlayer?.name || 'Striker'}
                          <br />
                          <small>(Striker) OUT</small>
                        </button>

                        <button
                          type="button"
                          className="admin-button"
                          disabled={saving}
                          onClick={() => confirmRunOut(nonStriker)}
                          style={{ background: '#dc2626', minHeight: 56 }}
                        >
                          {nonStrikerPlayer?.name || 'Non-Striker'}
                          <br />
                          <small>(Non-Striker) OUT</small>
                        </button>
                      </div>

                      <button
                        type="button"
                        className="admin-button"
                        disabled={saving}
                        onClick={() => setRunOutPicker(false)}
                        style={{ background: '#64748b', marginTop: 10 }}
                      >
                        CANCEL
                      </button>
                    </div>
                  )}

                  <p style={{ marginTop: 8, fontSize: 12, color: '#64748b' }}>
                    WD = Wide | NB = No Ball | W = Wicket
                  </p>

                  {/* CURRENT BATTERS - same layout as public App.jsx */}
                  <div style={{
                    margin: '0 0 20px', padding: 15, background: '#ffffff',
                    borderRadius: 12, border: '1px solid #dbe3ec'
                  }}>
                    <h3 style={{ margin: '0 0 14px', color: '#10243a' }}>🏏 BATTING</h3>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', background: 'white' }}>
                        <thead>
                          <tr style={{ background: '#10243a', color: 'white' }}>
                            <th style={{ textAlign: 'left', padding: 10 }}>Batter</th>
                            <th style={{ padding: 10 }}>R</th>
                            <th style={{ padding: 10 }}>B</th>
                            <th style={{ padding: 10 }}>4s</th>
                            <th style={{ padding: 10 }}>6s</th>
                            <th style={{ padding: 10 }}>SR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            { player: strikerPlayer, isStriker: true },
                            { player: nonStrikerPlayer, isStriker: false }
                          ].filter(row => row.player && !dismissedPlayerIds.includes(row.player.id)).map(row => {
                            const stats = battingStats.find(item => item.id === row.player.id)
                            const runs = stats?.runs || 0
                            const balls = stats?.ballsFaced || 0
                            return (
                              <tr key={row.player.id} style={{
                                background: row.isStriker ? '#dcfce7' : 'white',
                                fontWeight: row.isStriker ? 'bold' : 'normal',
                                borderBottom: '1px solid #e2e8f0'
                              }}>
                                <td style={{ textAlign: 'left', padding: 10, overflowWrap: 'anywhere' }}>
                                  {row.player.name}
                                  {row.isStriker && <span style={{ marginLeft: 5, fontSize: 13 }}>🏏</span>}
                                </td>
                                <td style={{ textAlign: 'center', padding: 10 }}>{runs}</td>
                                <td style={{ textAlign: 'center', padding: 10 }}>{balls}</td>
                                <td style={{ textAlign: 'center', padding: 10 }}>{stats?.fours || 0}</td>
                                <td style={{ textAlign: 'center', padding: 10 }}>{stats?.sixes || 0}</td>
                                <td style={{ textAlign: 'center', padding: 10 }}>{balls > 0 ? ((runs / balls) * 100).toFixed(2) : '0.00'}</td>
                              </tr>
                            )
                          })}
                          {!strikerPlayer && !nonStrikerPlayer && (
                            <tr><td colSpan="6" style={{ padding: 15, textAlign: 'center' }}>Batting will appear after selecting striker and non-striker.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* BATTING SCORECARD */}
                  <div style={{
                    marginTop: 24, padding: 15, background: '#ffffff',
                    borderRadius: 12, border: '1px solid #dbe3ec'
                  }}>
                    <h3 style={{ margin: '0 0 14px', color: '#10243a' }}>📊 BATTING SCORECARD</h3>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{
                        width: '100%', minWidth: 0, tableLayout: 'fixed',
                        borderCollapse: 'collapse', background: 'white'
                      }}>
                        <thead>
                          <tr style={{ background: '#10243a', color: 'white' }}>
                            <th style={{ textAlign: 'left', padding: 10 }}>Batter</th>
                            <th style={{ padding: 10 }}>R</th>
                            <th style={{ padding: 10 }}>B</th>
                            <th style={{ padding: 10 }}>4s</th>
                            <th style={{ padding: 10 }}>6s</th>
                            <th style={{ padding: 10 }}>SR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {battingStats.map(player => (
                            <tr key={player.id} style={{
                              background: player.isStriker ? '#dcfce7' : 'white',
                              fontWeight: player.isStriker ? 'bold' : 'normal',
                              borderBottom: '1px solid #e2e8f0'
                            }}>
                              <td style={{ textAlign: 'left', padding: 10, whiteSpace: 'nowrap' }}>
                                {player.name}
                                {player.isStriker && <span style={{ marginLeft: 5, fontSize: 13 }}>🏏</span>}
                                {player.isOut && <span style={{ color: '#dc2626', marginLeft: 5, fontSize: 10 }}>OUT</span>}
                              </td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.runs}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.ballsFaced}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.fours}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.sixes}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.strikeRate}</td>
                            </tr>
                          ))}
                          {battingStats.length === 0 && (
                            <tr><td colSpan="6" style={{ padding: 15, textAlign: 'center' }}>No batting players found.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <p style={{ fontSize: 12, marginTop: 10, color: '#64748b' }}>
                      🏏 = Striker | R = Runs | B = Balls | SR = Strike Rate
                    </p>
                  </div>

                  {/* BOWLING SCORECARD */}
                  <div style={{
                    marginTop: 20, padding: 15, background: '#ffffff',
                    borderRadius: 12, border: '1px solid #dbe3ec'
                  }}>
                    <h3 style={{ margin: '0 0 14px', color: '#10243a' }}>🎯 BOWLING</h3>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{
                        width: '100%', minWidth: 450,
                        borderCollapse: 'collapse', background: 'white'
                      }}>
                        <thead>
                          <tr style={{ background: '#10243a', color: 'white' }}>
                            <th style={{ textAlign: 'left', padding: 10 }}>Bowler</th>
                            <th style={{ padding: 10 }}>O</th>
                            <th style={{ padding: 10 }}>M</th>
                            <th style={{ padding: 10 }}>R</th>
                            <th style={{ padding: 10 }}>W</th>
                            <th style={{ padding: 10 }}>ECON</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bowlingStats.map(player => (
                            <tr key={player.id} style={{
                              background: player.isCurrentBowler ? '#dcfce7' : 'white',
                              fontWeight: player.isCurrentBowler ? 'bold' : 'normal',
                              borderBottom: '1px solid #e2e8f0'
                            }}>
                              <td style={{ textAlign: 'left', padding: 10, whiteSpace: 'nowrap' }}>{player.name}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.overs}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.maidens}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.runs}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.wickets}</td>
                              <td style={{ textAlign: 'center', padding: 10 }}>{player.economy}</td>
                            </tr>
                          ))}
                          {bowlingStats.length === 0 && (
                            <tr><td colSpan="6" style={{ padding: 15, textAlign: 'center' }}>No bowling recorded yet.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <p style={{ fontSize: 12, marginTop: 10, color: '#64748b' }}>
                      O = Overs | M = Maidens | R = Runs | W = Wickets | ECON = Economy
                    </p>
                  </div>
                </>
              ) : (
                <>
                  {inningsList.length === 0 && (
                    <>
                      <h3>Start First Innings</h3>

                      {/* MANUAL OVERS INPUT */}
                      <label>Match Overs</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        value={oversInput}
                        onChange={e => setOversInput(e.target.value)}
                        placeholder="Enter overs (e.g. 10, 20)"
                        disabled={saving}
                        style={{
                          height: 42,
                          padding: '8px 12px',
                          fontSize: 16,
                          borderRadius: 8,
                          marginBottom: 12
                        }}
                      />

                      <label>Batting Team</label>
                      <select value={battingTeam} onChange={e => setBattingTeam(e.target.value)}>
                        <option value="">Select Batting Team</option>
                        {[matchData.team1_id, matchData.team2_id].map(id => (
                          <option key={id} value={id}>{teamName(id)}</option>
                        ))}
                      </select>
                      <label>Bowling Team</label>
                      <select value={bowlingTeam} onChange={e => setBowlingTeam(e.target.value)}>
                        <option value="">Select Bowling Team</option>
                        {[matchData.team1_id, matchData.team2_id].map(id => (
                          <option key={id} value={id}>{teamName(id)}</option>
                        ))}
                      </select>
                      <button className="admin-button" onClick={startInnings} disabled={saving}>
                        {saving ? 'STARTING...' : 'START FIRST INNINGS'}
                      </button>
                    </>
                  )}

                  {inningsList.length === 1 && (
                    <>
                      <h3>Start Second Innings</h3>
                      <div style={{
                        padding: 12, margin: '12px 0',
                        background: '#e0f2fe', borderRadius: 8
                      }}>
                        <p>First Innings: <strong>{teamName(firstInnings?.batting_team_id)}</strong></p>
                        <p>Second Innings Batting: <strong>{teamName(firstInnings?.bowling_team_id)}</strong></p>
                        <p>Second Innings Bowling: <strong>{teamName(firstInnings?.batting_team_id)}</strong></p>
                        <p style={{ marginBottom: 0 }}>Teams are automatically reversed for the second innings.</p>
                        <p style={{ marginBottom: 0, marginTop: 8 }}>Match Overs: <strong>{matchData.total_overs}</strong></p>
                      </div>
                      <button className="admin-button" onClick={startInnings} disabled={saving || firstInnings?.status !== 'Completed'}>
                        {saving ? 'STARTING...' : 'START SECOND INNINGS'}
                      </button>
                    </>
                  )}

                  {bothInningsCompleted && !matchCompleted && !tiePending && (
                    <div style={{ padding: 16, marginTop: 16, borderRadius: 10, background: '#e0f2fe' }}>
                      <h3>Both Innings Completed</h3>
                      <p>Match result is ready to calculate.</p>
                      <button className="admin-button" onClick={finishMatch} disabled={resultSaving}>
                        {resultSaving ? 'CALCULATING...' : 'CALCULATE MATCH RESULT'}
                      </button>
                    </div>
                  )}

                  {tiePending && soRounds.length === 0 && (
                    <div style={{
                      padding: 16, marginTop: 16, borderRadius: 10,
                      background: '#fff7ed', border: '1px solid #f59e0b'
                    }}>
                      <h3>Match Tied!</h3>
                      <p>Select how the tie should be decided.</p>
                      <label>Tie Decision</label>
                      <select value={tieDecision} onChange={e => setTieDecision(e.target.value)} disabled={resultSaving}>
                        <option value="Super Over">Super Over</option>
                        <option value="1 Point Each">1 Point Each</option>
                      </select>
                      <button className="admin-button" onClick={saveTieDecision} disabled={resultSaving}>
                        {resultSaving ? 'SAVING...' : 'SAVE TIE DECISION'}
                      </button>
                      {matchResult?.tie_decision === 'Super Over' && (
                        <p style={{ marginTop: 12 }}>Super Over selected. Press START SUPER OVER below to begin.</p>
                      )}
                    </div>
                  )}

                  {/* SUPER OVER: 1 over | saare players available | 2 wickets = all out */}
                  {showSuperOver && (
                    <div style={{
                      padding: 16, marginTop: 16, borderRadius: 10,
                      background: '#fffbeb', border: '2px solid #f59e0b'
                    }}>
                      <h3 style={{ margin: '0 0 4px', color: '#92400e' }}>
                        ⚡ SUPER OVER{soLatestRound ? ` - Round ${soLatestRound.round_number}` : ''}
                      </h3>
                      <p style={{ margin: '0 0 12px', fontSize: 13, color: '#78350f' }}>
                        1 over | {SO_MAX_WICKETS} wickets = all out | saare players available
                      </p>

                      {soRounds.length > 0 && (
                        <button
                          type="button"
                          className="admin-button"
                          onClick={restartSuperOver}
                          disabled={soSaving}
                          style={{ background: '#d97706', marginBottom: 12 }}
                        >
                          {soSaving ? 'PLEASE WAIT...' : '↻ RESTART SUPER OVER'}
                        </button>
                      )}

                      {soSortedInnings.length > 0 && (
                        <div style={{ marginBottom: 12 }}>
                          {soSortedInnings.map(item => {
                            const itemStats = getSoStats(item.id)
                            const roundNumber = soRounds.find(round => round.id === item.round_id)?.round_number
                            return (
                              <div key={item.id} style={{
                                padding: '8px 10px', marginBottom: 6, borderRadius: 8,
                                background: '#ffffff', border: '1px solid #fde68a', fontSize: 13
                              }}>
                                Round {roundNumber} | {item.innings_number === 1 ? '1st' : '2nd'} innings:{' '}
                                <strong>{teamName(item.batting_team_id)}</strong>{' '}
                                <strong>{itemStats.runs}/{itemStats.wickets}</strong>{' '}
                                ({itemStats.overs}/1 ov)
                                {item.status === 'Live' ? ' - LIVE' : ''}
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {soLatestRound?.status === 'Completed' && soLatestRound.winner_team_id && (
                        <p style={{ margin: '0 0 12px', fontWeight: 700, color: '#166534' }}>
                          Super Over Winner: {teamName(soLatestRound.winner_team_id)}
                        </p>
                      )}

                      {soNeedsStart && (
                        <button className="admin-button" onClick={startSuperOverRound} disabled={soSaving}>
                          {soSaving ? 'STARTING...' : soRounds.length === 0 ? 'START SUPER OVER' : 'START NEXT SUPER OVER'}
                        </button>
                      )}

                      {soNeedsTieDecision && (
                        <div style={{ padding: 12, borderRadius: 8, background: '#ffffff', border: '1px solid #fde68a' }}>
                          <h4 style={{ margin: '0 0 6px', color: '#92400e' }}>Super Over Tied!</h4>
                          <label>Tie Decision</label>
                          <select value={soTieChoice} onChange={e => setSoTieChoice(e.target.value)} disabled={soSaving}>
                            <option value="Another Super Over">Another Super Over</option>
                            <option value="1 Point Each">1 Point Each</option>
                          </select>
                          <button className="admin-button" onClick={decideSuperOverTie} disabled={soSaving}>
                            {soSaving ? 'SAVING...' : 'SAVE DECISION'}
                          </button>
                        </div>
                      )}

                      {soNeedsFinish && (
                        <button className="admin-button" onClick={finishSuperOverManually} disabled={soSaving}>
                          {soSaving ? 'CALCULATING...' : 'CALCULATE SUPER OVER RESULT'}
                        </button>
                      )}

                      {/* Ab players pehle select nahi karne: sidhe innings start karo */}
                      {soNeedsInnings && soTeams && (
                        <div style={{ padding: 12, borderRadius: 8, background: '#ffffff', border: '1px solid #fde68a' }}>
                          <h4 style={{ margin: '0 0 6px', color: '#92400e' }}>
                            Start {soRoundInnings.length === 0 ? 'First' : 'Second'} Super Over Innings
                          </h4>
                          <p style={{ margin: '0 0 6px', fontSize: 13 }}>
                            Batting: <strong>{teamName(soTeams.batting)}</strong> | Bowling: <strong>{teamName(soTeams.bowling)}</strong>
                          </p>
                          {soRoundInnings.length === 1 && (
                            <p style={{ margin: '0 0 6px', fontSize: 13 }}>
                              Target: <strong>{getSoStats(soRoundInnings[0].id).runs + 1}</strong>
                            </p>
                          )}
                          <p style={{ margin: '0 0 10px', fontSize: 12, color: '#78350f' }}>
                            Dono teams ke saare players batter / bowler ke liye available honge. Innings start hone ke baad striker, non-striker aur bowler select karo.
                          </p>

                          <button className="admin-button" onClick={startSuperOverInnings} disabled={soSaving}>
                            {soSaving ? 'STARTING...' : `START ${soRoundInnings.length === 0 ? 'FIRST' : 'SECOND'} SUPER OVER INNINGS`}
                          </button>
                        </div>
                      )}

                      {soLiveInnings && soLiveStats && (
                        <>
                          <div style={{
                            background: 'linear-gradient(145deg, #15324f, #1f4d73)',
                            color: '#ffffff', borderRadius: 12, padding: 14, margin: '8px 0 14px'
                          }}>
                            <div style={{
                              display: 'flex', justifyContent: 'space-between',
                              alignItems: 'flex-start', gap: 12, flexWrap: 'wrap',
                              paddingBottom: 10, borderBottom: '1px solid rgba(203, 213, 225, 0.22)'
                            }}>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <span style={{
                                  display: 'inline-block', padding: '3px 12px', borderRadius: 20,
                                  fontSize: 10, fontWeight: 900, background: '#fef3c7', color: '#92400e'
                                }}>
                                  ⚡ SUPER OVER LIVE
                                </span>
                                <div style={{ fontSize: 20, fontWeight: 800, marginTop: 6, overflowWrap: 'anywhere' }}>
                                  {teamName(soLiveInnings.batting_team_id)}
                                </div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#bfdbfe', marginTop: 2 }}>
                                  {soLiveInnings.innings_number === 1 ? '1st Innings' : '2nd Innings'}
                                </div>
                                {soLiveInnings.target_runs && (
                                  <div style={{ fontSize: 12, fontWeight: 700, color: '#bfdbfe', marginTop: 2 }}>
                                    Target: {soLiveInnings.target_runs}
                                  </div>
                                )}
                              </div>

                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <div style={{ fontSize: 34, lineHeight: 1.1, fontWeight: 800 }}>
                                  {soLiveStats.runs}/{soLiveStats.wickets}
                                </div>
                                <div style={{ fontSize: 14, fontWeight: 700, color: '#dbeafe', marginTop: 3 }}>
                                  ({soLiveStats.overs}/1 ov)
                                </div>
                                <div style={{ fontSize: 12, fontWeight: 600, color: '#bfdbfe', marginTop: 4 }}>
                                  Extras: {soLiveStats.extras} | RR: {soLiveStats.legalBalls > 0 ? (soLiveStats.runs * 6 / soLiveStats.legalBalls).toFixed(2) : '0.00'}
                                </div>
                              </div>
                            </div>

                            <div style={{ marginTop: 10 }}>
                              {[
                                { id: soStriker, isStriker: true },
                                { id: soNonStriker, isStriker: false }
                              ].filter(item => item.id).map(item => {
                                const batterPlayer = players.find(p => p.id === item.id)
                                const line = getSoBatterLine(soLiveStats.balls, item.id)
                                return (
                                  <div key={item.id} style={{
                                    display: 'flex', justifyContent: 'space-between', gap: 10,
                                    padding: '7px 10px', marginBottom: 4, borderRadius: 8,
                                    background: item.isStriker ? 'rgba(134, 239, 172, 0.18)' : 'transparent',
                                    color: item.isStriker ? '#86efac' : '#f1f5f9',
                                    fontWeight: item.isStriker ? 800 : 600, fontSize: 15
                                  }}>
                                    <span>{batterPlayer?.name || 'Player'}{item.isStriker ? ' 🏏' : ''}</span>
                                    <strong>{line.runs} ({line.faced})</strong>
                                  </div>
                                )
                              })}
                            </div>

                            {soBowler && (
                              <div style={{ marginTop: 6, textAlign: 'center', color: '#cbd5e1', fontSize: 14 }}>
                                Bowler: <strong style={{ color: '#ffffff' }}>{players.find(p => p.id === soBowler)?.name || 'Player'}</strong>
                              </div>
                            )}

                            {soLiveInnings.innings_number === 2 && soLiveInnings.target_runs && (
                              <div style={{ marginTop: 8, textAlign: 'center', color: '#86efac', fontSize: 15, fontWeight: 800 }}>
                                {!soTargetReached
                                  ? `${Math.max(0, soLiveInnings.target_runs - soLiveStats.runs)} ${Math.max(0, soLiveInnings.target_runs - soLiveStats.runs) === 1 ? 'run' : 'runs'} needed in ${soBallsLeft} ${soBallsLeft === 1 ? 'ball' : 'balls'}`
                                  : 'TARGET ACHIEVED!'}
                              </div>
                            )}

                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(203, 213, 225, 0.22)' }}>
                              <div style={{ fontSize: 12, fontWeight: 900, marginBottom: 8 }}>BALLS</div>
                              <div className="public-ball-list">
                                {soLiveStats.balls.map((ball, index) => (
                                  <div
                                    key={ball.id || index}
                                    className={`public-ball ${ball.is_wicket ? 'wicket' : ball.extra_type ? 'extra' : (Number(ball.runs_scored) === 4 || Number(ball.runs_scored) === 6) ? 'boundary' : ''}`}
                                    title={ball.commentary || ''}
                                  >
                                    {getBallLabel(ball)}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* PLAYER SELECTIONS: batting / bowling team ke SAARE players */}
                          <div className="player-selection-grid">
                            <div className="player-selection-field">
                              <label className="player-role-label striker-role-label">🏏 STRIKER</label>
                              <select
                                value={soStriker}
                                onChange={e => soSelectBatter('striker', e.target.value)}
                                className="player-role-select striker-role-select"
                              >
                                <option value="">Select Striker</option>
                                {soBatterPlayers.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} {p.jersey_number ? `(#${p.jersey_number})` : ''}
                                    {soDismissedIds.includes(p.id) ? ' (Previously OUT)' : ''}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="player-selection-field">
                              <label className="player-role-label non-striker-role-label">👤 NON-STRIKER</label>
                              <select
                                value={soNonStriker}
                                onChange={e => soSelectBatter('nonStriker', e.target.value)}
                                className="player-role-select non-striker-role-select"
                              >
                                <option value="">Select Non-Striker</option>
                                {soBatterPlayers.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} {p.jersey_number ? `(#${p.jersey_number})` : ''}
                                    {soDismissedIds.includes(p.id) ? ' (Previously OUT)' : ''}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="player-selection-field">
                              <label className="player-role-label bowler-role-label">🎯 BOWLER</label>
                              <select
                                value={soBowler}
                                onChange={e => setSoBowler(e.target.value)}
                                className="player-role-select bowler-role-select"
                              >
                                <option value="">Select Bowler</option>
                                {soBowlingPlayers.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} {p.jersey_number ? `(#${p.jersey_number})` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="player-selection-field">
                              <label className="player-role-label wicket-role-label">⚡ WICKET TYPE</label>
                              <select
                                value={soWicketType}
                                onChange={e => {
                                  setSoWicketType(e.target.value)
                                  setSoRunOutPicker(false)
                                }}
                                className="player-role-select wicket-role-select"
                              >
                                {[
                                  'Bowled', 'Caught', 'LBW', 'Run Out',
                                  'Stumped', 'Hit Wicket', 'Retired Out'
                                ].map(type => <option key={type} value={type}>{type}</option>)}
                              </select>
                            </div>
                          </div>

                          <h3 style={{ marginTop: 18, marginBottom: 10, fontSize: 18, color: '#10243a' }}>
                            Update Ball (Super Over)
                          </h3>

                          <div style={{
                            display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10
                          }}>
                            {['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB', 'NB1', 'NB2', 'NB3', 'NB4', 'NB6', 'D1', 'D2', 'BD1', 'BD2'].map(value => (
                              <button
                                key={value}
                                className="admin-button"
                                disabled={
                                  soSaving || soTargetReached ||
                                  soLiveInnings.status !== 'Live' ||
                                  soLiveStats.legalBalls >= 6 ||
                                  soLiveStats.wickets >= SO_MAX_WICKETS
                                }
                                onClick={() => handleSoBallButton(value)}
                                style={{
                                  minHeight: 48, fontSize: 19, borderRadius: 9,
                                  background: value === 'W' ? '#dc2626'
                                    : value === 'WD' || value.startsWith('NB') ? '#d97706'
                                    : undefined
                                }}
                              >
                                {value}
                              </button>
                            ))}
                          </div>

                          {soRunOutPicker && (
                            <div style={{
                              marginTop: 14, padding: 14, borderRadius: 10,
                              background: '#fff7ed', border: '2px solid #f59e0b'
                            }}>
                              <h4 style={{ margin: '0 0 10px', color: '#92400e' }}>
                                🏃 Run Out: kaun out hua?
                              </h4>

                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <button
                                  type="button"
                                  className="admin-button"
                                  disabled={soSaving}
                                  onClick={() => confirmSoRunOut(soStriker)}
                                  style={{ background: '#dc2626', minHeight: 56 }}
                                >
                                  {players.find(p => p.id === soStriker)?.name || 'Striker'}
                                  <br />
                                  <small>(Striker) OUT</small>
                                </button>

                                <button
                                  type="button"
                                  className="admin-button"
                                  disabled={soSaving}
                                  onClick={() => confirmSoRunOut(soNonStriker)}
                                  style={{ background: '#dc2626', minHeight: 56 }}
                                >
                                  {players.find(p => p.id === soNonStriker)?.name || 'Non-Striker'}
                                  <br />
                                  <small>(Non-Striker) OUT</small>
                                </button>
                              </div>

                              <button
                                type="button"
                                className="admin-button"
                                disabled={soSaving}
                                onClick={() => setSoRunOutPicker(false)}
                                style={{ background: '#64748b', marginTop: 10 }}
                              >
                                CANCEL
                              </button>
                            </div>
                          )}

                          <p style={{ marginTop: 8, fontSize: 12, color: '#64748b' }}>
                            WD = Wide | NB = No Ball | W = Wicket | D = Team Declared | BD = Batter Declared | Super Over: 6 balls or {SO_MAX_WICKETS} wickets
                          </p>
                        </>
                      )}

                      {/* SUPER OVER BALL HISTORY + EDIT */}
                      {soHistoryRows.length > 0 && (
                        <div style={{
                          marginTop: 16, padding: 12, borderRadius: 8,
                          background: '#ffffff', border: '1px solid #fde68a'
                        }}>
                          <h4 style={{ margin: '0 0 10px', color: '#92400e' }}>📋 SUPER OVER BALL HISTORY</h4>
                          <div style={{ overflowX: 'auto' }}>
                            <table>
                              <thead>
                                <tr>
                                  <th>Inn</th><th>Ball</th><th>Runs</th><th>Extra</th><th>Wicket</th><th>Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {[...soHistoryRows].reverse().map(ball => (
                                  <tr key={ball.id}>
                                    <td>{ball.inningsNumber}</td>
                                    <td>{ball.displayNumber}</td>
                                    <td>{ball.runs_scored}</td>
                                    <td>{ball.extra_type || '-'}{ball.extra_runs ? ` (+${ball.extra_runs})` : ''}</td>
                                    <td>
                                      {ball.is_wicket
                                        ? `${ball.wicket_type}${
                                            ball.dismissed_player_id
                                              ? ` (${players.find(p => p.id === ball.dismissed_player_id)?.name || ''})`
                                              : ''
                                          }`
                                        : '-'}
                                    </td>
                                    <td>
                                      <button type="button" onClick={() => startSoEditBall(ball)} disabled={soSaving}>EDIT</button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {soEditingBall && (
                            <div style={{
                              marginTop: 16, padding: 14,
                              border: '2px solid #d97706', borderRadius: 10
                            }}>
                              <h4 style={{ margin: '0 0 8px' }}>Edit Super Over Ball</h4>
                              <label>Batsman Runs</label>
                              <input type="number" min="0" step="1" value={soEditRuns} onChange={e => setSoEditRuns(e.target.value)} />

                              <label>Extra Type</label>
                              <select value={soEditExtraType} onChange={e => setSoEditExtraType(e.target.value)}>
                                <option value="">No Extra</option>
                                <option value="Wide">Wide</option>
                                <option value="No Ball">No Ball</option>
                                <option value="Bye">Bye</option>
                                <option value="Leg Bye">Leg Bye</option>
                              </select>

                              <label>Extra Runs</label>
                              <input type="number" min="0" step="1" value={soEditExtraRuns} onChange={e => setSoEditExtraRuns(e.target.value)} />

                              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 }}>
                                <input type="checkbox" checked={soEditIsWicket} onChange={e => setSoEditIsWicket(e.target.checked)} />
                                Wicket
                              </label>

                              {soEditIsWicket && (
                                <>
                                  <label>Wicket Type</label>
                                  <select value={soEditWicketType} onChange={e => setSoEditWicketType(e.target.value)}>
                                    {[
                                      'Bowled', 'Caught', 'LBW', 'Run Out',
                                      'Stumped', 'Hit Wicket', 'Retired Out'
                                    ].map(type => <option key={type} value={type}>{type}</option>)}
                                  </select>
                                </>
                              )}

                              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                                <button className="admin-button" onClick={saveSoEditedBall} disabled={soSaving}>
                                  {soSaving ? 'SAVING...' : 'SAVE CHANGES'}
                                </button>
                                <button
                                  type="button"
                                  className="admin-button"
                                  onClick={cancelSoEditBall}
                                  disabled={soSaving}
                                  style={{ background: '#64748b' }}
                                >
                                  CANCEL
                                </button>
                              </div>

                              {soEditMessage && <p style={{ fontWeight: 'bold', marginTop: 10 }}>{soEditMessage}</p>}
                            </div>
                          )}
                        </div>
                      )}

                      {soMessage && <p style={{ marginTop: 12, fontWeight: 'bold' }}>{soMessage}</p>}
                    </div>
                  )}

                  {matchCompleted && (
                    <div style={{ padding: 16, marginTop: 16, borderRadius: 10, background: '#dcfce7' }}>
                      <h3>Match Completed</h3>
                      <p>Winner: <strong>{teamName(matchResult?.winner_team_id)}</strong></p>
                      <p>Result: <strong>{matchResult?.winning_margin || matchResult?.result_description || 'Completed'}</strong></p>
                      <p>Points table has been updated.</p>
                    </div>
                  )}
                  {matchCompleted && (
                    <div style={{ padding: 16, marginTop: 14, borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe' }}>
                      <h3>🏅 Man of the Match</h3>
                      <p style={{ margin: '6px 0 10px' }}>
                        Winner team players are listed first. Ranking points = Runs + 4s bonus (1 each) + 6s bonus (2 each) + (Wickets × 20).
                      </p>
                      <div style={{ overflowX: 'auto', background: '#fff', borderRadius: 8 }}>
                        <table style={{ width: '100%', minWidth: 360, borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: '#10243a', color: '#fff', textAlign: 'left' }}>
                              <th style={{ padding: 9 }}>Player name</th>
                              <th style={{ padding: 9, textAlign: 'center' }}>Runs (Balls)</th>
                              <th style={{ padding: 9, textAlign: 'center' }}>Wickets</th>
                            </tr>
                          </thead>
                          <tbody>
                            {manOfMatchCandidates.map(player => (
                              <tr
                                key={player.id}
                                onClick={() => setAwardPlayerId(player.id)}
                                style={{
                                  cursor: 'pointer',
                                  background: awardPlayerId === player.id ? '#dbeafe' : '#fff',
                                  borderBottom: '1px solid #e2e8f0',
                                  fontWeight: awardPlayerId === player.id ? 700 : 400
                                }}
                              >
                                <td style={{ padding: 9 }}>
                                  {awardPlayerId === player.id ? '✓ ' : ''}{player.name}
                                  <div style={{ fontSize: 12, color: '#64748b' }}>{teamName(player.team_id)}</div>
                                </td>
                                <td style={{ padding: 9, textAlign: 'center' }}>{player.matchRuns} ({player.matchBalls})</td>
                                <td style={{ padding: 9, textAlign: 'center' }}>{player.matchWickets}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <button type="button" className="admin-button" disabled={saving || !awardPlayerId} onClick={() => savePlayerAward('Man of the Match', awardPlayerId, selectedMatch)}>
                        {saving ? 'SAVING...' : (playerAwards.some(x => x.award_type === 'Man of the Match' && x.match_id === selectedMatch) ? 'UPDATE MAN OF THE MATCH' : 'SAVE MAN OF THE MATCH')}
                      </button>
                      {playerAwards.find(x => x.award_type === 'Man of the Match' && x.match_id === selectedMatch) && (
                        <p style={{ marginTop: 8 }}>Saved: <strong>{players.find(p => p.id === playerAwards.find(x => x.award_type === 'Man of the Match' && x.match_id === selectedMatch)?.player_id)?.name || 'Player'}</strong></p>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {message && <p style={{ marginTop: 14, fontWeight: 'bold' }}>{message}</p>}
        </section>

        {currentInnings && (
          <section className="teams-section">
            <h2>🔢 MANUAL BATTING ORDER</h2>
            <p>↑ ↓ se batting position badlo. Phir Save dabao.</p>

            {battingOrder.map((player, index) => (
              <div key={player.id} style={{
                display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', gap: 10, padding: 10,
                marginBottom: 8, border: '1px solid #ddd', borderRadius: 8
              }}>
                <strong>
                  {index + 1}. {player.name}
                  {player.jersey_number ? ` (#${player.jersey_number})` : ''}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={() => movePlayer(index, -1)} disabled={index === 0}>↑</button>
                  <button type="button" onClick={() => movePlayer(index, 1)} disabled={index === battingOrder.length - 1}>↓</button>
                </div>
              </div>
            ))}

            <button className="admin-button" onClick={saveBattingOrder} disabled={saving || battingOrder.length === 0}>
              SAVE BATTING ORDER
            </button>
            {orderMessage && <p>{orderMessage}</p>}
          </section>
        )}

        {currentInnings && (
          <section className="teams-section">
            <h2>📋 BALL HISTORY</h2>
            <p>
              Total: <strong>{totalRuns}/{totalWickets}</strong>
              {' '} | Overs: <strong>{oversText}</strong>
              {' '} | Extras: <strong>{extras}</strong>
            </p>

            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Ball</th><th>Runs</th><th>Extra</th><th>Wicket</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {[...deliveries].reverse().map(ball => (
                    <tr key={ball.id}>
                      <td>{ball.ball_number}</td>
                      <td>{ball.runs_scored}</td>
                      <td>{ball.extra_type || '-'}{ball.extra_runs ? ` (+${ball.extra_runs})` : ''}</td>
                      <td>
                        {ball.is_wicket
                          ? `${ball.wicket_type}${
                              ball.dismissed_player_id
                                ? ` (${players.find(p => p.id === ball.dismissed_player_id)?.name || ''})`
                                : ''
                            }`
                          : '-'}
                      </td>
                      <td>
                        <button type="button" onClick={() => startEditBall(ball)} disabled={saving}>EDIT</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editingBall && (
              <div style={{
                marginTop: 20, padding: 16,
                border: '2px solid #d97706', borderRadius: 10
              }}>
                <h3>Edit Ball #{editingBall.ball_number}</h3>
                <label>Batsman Runs</label>
                <input type="number" min="0" step="1" value={editRuns} onChange={e => setEditRuns(e.target.value)} />

                <label>Extra Type</label>
                <select value={editExtraType} onChange={e => setEditExtraType(e.target.value)}>
                  <option value="">No Extra</option>
                  <option value="Wide">Wide</option>
                  <option value="No Ball">No Ball</option>
                  <option value="Bye">Bye</option>
                  <option value="Leg Bye">Leg Bye</option>
                </select>

                <label>Extra Runs</label>
                <input type="number" min="0" step="1" value={editExtraRuns} onChange={e => setEditExtraRuns(e.target.value)} />

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 }}>
                  <input type="checkbox" checked={editIsWicket} onChange={e => setEditIsWicket(e.target.checked)} />
                  Wicket
                </label>

                {editIsWicket && (
                  <>
                    <label>Wicket Type</label>
                    <select value={editWicketType} onChange={e => setEditWicketType(e.target.value)}>
                      {[
                        'Bowled', 'Caught', 'LBW', 'Run Out',
                        'Stumped', 'Hit Wicket', 'Retired Out'
                      ].map(type => <option key={type} value={type}>{type}</option>)}
                    </select>
                  </>
                )}

                <div style={{
                  display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16
                }}>
                  <button className="admin-button" onClick={saveEditedBall} disabled={saving}>
                    {saving ? 'SAVING...' : 'SAVE CHANGES'}
                  </button>
                  <button
                    type="button"
                    className="admin-button"
                    onClick={cancelEditBall}
                    disabled={saving}
                    style={{ background: '#64748b' }}
                  >
                    CANCEL
                  </button>
                </div>

                {editMessage && <p style={{ fontWeight: 'bold', marginTop: 10 }}>{editMessage}</p>}
              </div>
            )}
          </section>
        )}
        <section className="teams-section" style={{ marginTop: 20 }}>
          <h2>🏆 MAN OF THE SERIES</h2>
          {isTournamentComplete ? (
            <>
              <p>All non-cancelled tournament matches are completed.</p>
              <label>Select Player</label>
              <select value={seriesPlayerId} onChange={e => setSeriesPlayerId(e.target.value)}>
                <option value="">Select Man of the Series</option>
                {players.map(p => <option key={p.id} value={p.id}>{p.name} ({teamName(p.team_id)})</option>)}
              </select>
              <button type="button" className="admin-button" disabled={saving || !seriesPlayerId} onClick={() => savePlayerAward('Man of the Series', seriesPlayerId)}>
                {saving ? 'SAVING...' : (playerAwards.some(x => x.award_type === 'Man of the Series') ? 'UPDATE MAN OF THE SERIES' : 'SAVE MAN OF THE SERIES')}
              </button>
            </>
          ) : <p>Available after all non-cancelled tournament matches are completed.</p>}
          {playerAwards.find(x => x.award_type === 'Man of the Series') && (
            <p>Current Man of the Series: <strong>{players.find(p => p.id === playerAwards.find(x => x.award_type === 'Man of the Series')?.player_id)?.name || 'Player'}</strong></p>
          )}
          {awardMessage && <p style={{ marginTop: 8, fontWeight: 700 }}>{awardMessage}</p>}
        </section>

        <section className="teams-section" style={{ marginTop: 20 }}>
          <h2>📊 OVERALL PLAYER STATISTICS</h2>
          <p style={{ margin: '0 0 10px', fontSize: 13, color: '#64748b' }}>
            ALL PLAYER STATISTICS
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#10243a', color: '#fff' }}>
                  <th style={{ padding: 9, textAlign: 'center', width: 44 }}>#</th>
                  {statsColumns.map(column => {
                    const isActive = statsSort.key === column.key
                    return (
                      <th
                        key={column.key}
                        aria-sort={isActive ? (statsSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                        style={{ padding: 0, textAlign: column.align || 'center' }}
                      >
                        <button
                          type="button"
                          onClick={() => handleStatsSort(column.key)}
                          title={`Sort by ${column.label}`}
                          style={{
                            width: '100%',
                            padding: 9,
                            border: 0,
                            cursor: 'pointer',
                            font: 'inherit',
                            fontWeight: 700,
                            color: isActive ? '#fbbf24' : '#fff',
                            background: isActive ? 'rgba(251, 191, 36, 0.16)' : 'transparent',
                            textAlign: column.align || 'center',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {column.label}
                          <span style={{ marginLeft: 4, fontSize: 10, opacity: isActive ? 1 : 0.4 }}>
                            {isActive ? (statsSort.dir === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {sortedPlayerStats.map((p, index) => {
                  const medal = getStatMedal(p, index)
                  return (
                    <tr key={p.id} style={{
                      borderBottom: '1px solid #e2e8f0',
                      background: medal ? '#fffbeb' : undefined
                    }}>
                      <td style={{ textAlign: 'center', padding: 9, whiteSpace: 'nowrap' }}>
                        {medal || index + 1}
                      </td>
                      <td style={{ padding: 9, fontWeight: medal ? 700 : 400 }}>{p.name}</td>
                      <td style={{ textAlign: 'center' }}>{p.matchesPlayed}</td>
                      <td style={{ textAlign: 'center' }}>{p.runs}</td>
                      <td style={{ textAlign: 'center' }}>{p.wickets}</td>
                      <td style={{ textAlign: 'center' }}>{p.ballsFaced}</td>
                      <td style={{ textAlign: 'center' }}>{p.strikeRate}</td>
                      <td style={{ textAlign: 'center' }}>{p.oversBowled}</td>
                      <td style={{ textAlign: 'center' }}>{p.economy}</td>
                    </tr>
                  )
                })}
                {sortedPlayerStats.length === 0 && (
                  <tr><td colSpan="9" style={{ padding: 15, textAlign: 'center' }}>No player statistics yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

      </main>

      <SupportFooter />
    </div>
  )
}

export default Admin
