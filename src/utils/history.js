const maxHistoryLength = 50

// Kept in memory, so history is lost when the server restarts
const historyByRoom = new Map()

const addToHistory = (room, message) => {
    const history = getHistory(room)
    historyByRoom.set(room, [...history, message].slice(-maxHistoryLength))
}

const getHistory = (room) => {
    return historyByRoom.get(room) || []
}

module.exports = {
    addToHistory,
    getHistory
}
