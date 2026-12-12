
export const initialTeams = [
  {
    id: 1,
    name: "Bamzzi Worriors",
    owner: "Anil Bamne",
    ownerMobile: "+91 88792 92858",
    players: []
  },
  {
    id: 2,
    name: "Anmay Dominator",
    owner: "Akash Patil",
    ownerMobile: "+91 83080 91561",
    players: []
  },
  {
    id: 3,
    name: "Mangai Devi 11",
    owner: "Mohan Kagankar",
    ownerMobile: "+91 70575 35411",
    players: []
  },
  {
    id: 4,
    name: "Maratha Worriors",
    owner: "Sarvesh Khangutkar",
    ownerMobile: "+91 96898 96058",
    players: []
  }
]

export const MAX_PLAYERS = 16

export const createPlayer = (id, name, jerseyNumber, battingPosition) => ({
  id,
  name,
  jerseyNumber,
  battingPosition
})

export const initialMatches = [
  {
    id: 1,
    round: 1,
    name: "Match 01",
    team1Id: 1,
    team2Id: 2,
    status: "Upcoming"
  },
  {
    id: 2,
    round: 1,
    name: "Match 02",
    team1Id: 3,
    team2Id: 4,
    status: "Upcoming"
  },
  {
    id: 3,
    round: 2,
    name: "Match 03",
    team1Id: 1,
    team2Id: 3,
    status: "Upcoming"
  },
  {
    id: 4,
    round: 2,
    name: "Match 04",
    team1Id: 2,
    team2Id: 4,
    status: "Upcoming"
  },
  {
    id: 5,
    round: 3,
    name: "Match 05",
    team1Id: 1,
    team2Id: 4,
    status: "Upcoming"
  },
  {
    id: 6,
    round: 3,
    name: "Match 06",
    team1Id: 2,
    team2Id: 3,
    status: "Upcoming"
  }
]
