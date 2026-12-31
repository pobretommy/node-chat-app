const path = require('path')
const http = require('http')
const express = require('express')
const socketio = require('socket.io')
const Filter = require('bad-words')
const { generateMessage, generateLocationMessage } = require('./utils/messages')
const { addUser, removeUser, getUser, getUsersInRoom } = require('./utils/users')

const app = express()
const server = http.createServer(app)
const io = socketio(server)

const port = process.env.PORT || 3000
const publicDirectoryPath = path.join(__dirname, '../public')

app.use(express.static(publicDirectoryPath))

// let count = 0

io.on('connection', (socket) => {
    console.log('New WebSocket connection')

    // socket.emit('countUpdated', count)

    // socket.on('increment', () => {
    //     count++
    //     io.emit('countUpdated', count)
    // })

    // socket.on('join', ({ username, room }) => {
    socket.on('join', (options, callback) => {        
        const currentUser = getUser(socket.id)

        if (currentUser) {
            if (typeof options.room !== 'string' || !options.room.trim()) {
                return callback('Room is required!')
            }

            const room = options.room.trim().toLowerCase()
            const existingUser = getUsersInRoom(room).find((user) => {
                return user.id !== socket.id && user.username === currentUser.username
            })

            if (existingUser) {
                return callback('Username is in use!')
            }

            if (room === currentUser.room) {
                return callback()
            }

            const previousRoom = currentUser.room
            socket.leave(previousRoom)
            currentUser.room = room
            socket.join(room)

            io.to(previousRoom).emit('message', generateMessage('Admin', `${currentUser.username} has left!`))
            io.to(previousRoom).emit('roomData', {
                room: previousRoom,
                users: getUsersInRoom(previousRoom)
            })
            socket.emit('message', generateMessage('Admin', `You joined ${room.replace(/\b[a-z]/g, (letter) => letter.toUpperCase())}.`))
            socket.broadcast.to(room).emit('message', generateMessage('Admin', `${currentUser.username} has joined!`))
            io.to(room).emit('roomData', {
                room,
                users: getUsersInRoom(room)
            })
            return callback()
        }

        const { error, user } = addUser({ id: socket.id, ...options })

        if (error) {
            return callback(error)
        }

        socket.join(user.room)

        // socket.emit('message', generateMessage('Welcome!'))
        // socket.broadcast.to(user.room).emit('message', generateMessage(`${user.username} has joined!`))
        socket.emit('message', generateMessage('Admin', 'Welcome!'))
        socket.broadcast.to(user.room).emit('message', generateMessage('Admin', `${user.username} has joined!`))

        io.to(user.room).emit('roomData', {
            room: user.room,
            users: getUsersInRoom(user.room)
        })

        // socket.emit, io.emit, socket.broadcast.emit
        // io.to.emit, socket.broadcast.to.emit

        callback()        
    })    

    //socket.emit('message', 'Welcome!')
    //socket.emit('message', generateMessage('Welcome!'))    

    //socket.broadcast.emit('message', 'A new user has joined!')
    //socket.broadcast.emit('message', generateMessage('A new user has joined!'))

    socket.on('sendMessage', (message, callback) => {
        const user = getUser(socket.id)        
        const filter = new Filter()

        if (filter.isProfane(message)) {
            return callback('Profanity is not allowed!')
            // return callback(filter.clean(message))
        }

        // io.to('Center City').emit('message', generateMessage(message))
        io.to(user.room).emit('message', generateMessage(user.username, message))        
        callback()
    })

    socket.on('sendLocation', (xcoords, callback) => {
        const user = getUser(socket.id)        
        io.to(user.room).emit('locationMessage', generateLocationMessage(user.username, `https://google.com/maps?q=${xcoords.latitude},${xcoords.longitude}`))        
        // io.emit('locationMessage', generateLocationMessage(`https://google.com/maps?q=${xcoords.latitude},${xcoords.longitude}`))
        // io.emit('message', `Location: ${xcoords.latitude}, ${xcoords.longitude}`)
        callback()
    })

    socket.on('disconnect', () => {
        const user = removeUser(socket.id)

    //     io.emit('message', generateMessage('A user has left!'))
        if (user) {
            io.to(user.room).emit('message', generateMessage('Admin', `${user.username} has left!`))
            io.to(user.room).emit('roomData', {
                room: user.room,
                users: getUsersInRoom(user.room)
            })            
        }
    })    
})

server.listen(port, () => {
    console.log(`Server is up on port ${port}!`)
})