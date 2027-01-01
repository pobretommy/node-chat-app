const socket = io()

// socket.on('countUpdated', (count) => {
//     console.log('The count has been updated!', count)
// })

// document.querySelector('#increment').addEventListener('click', () => {
//     console.log('Clicked')
//     socket.emit('increment')
// })

// Elements
const $messageForm = document.querySelector('#message-form')
const $messageFormInput = $messageForm.querySelector('input')
const $messageFormButton = $messageForm.querySelector('button')
const $sendLocationButton = document.querySelector('#send-location')
const $messages = document.querySelector('#messages')

// Templates
const messageTemplate = document.querySelector('#message-template').innerHTML
const locationMessageTemplate = document.querySelector('#location-message-template').innerHTML
const sidebarTemplate = document.querySelector('#sidebar-template').innerHTML

// Options
const { username, room: requestedRoom } = Qs.parse(location.search, { ignoreQueryPrefix: true })
const availableRooms = ['a', 'b', 'c']
const normalizedRequestedRoom = typeof requestedRoom === 'string' ? requestedRoom.trim().toLowerCase() : ''
const room = availableRooms.includes(normalizedRequestedRoom)
    ? normalizedRequestedRoom
    : availableRooms[0]
let currentRoom

const ackTimeout = 5000
const rejoinDelay = 3000
const maxRejoinAttempts = 20

const autoscroll = () => {
    // New message element
    const $newMessage = $messages.lastElementChild

    // Height of the new message
    const newMessageStyles = getComputedStyle($newMessage)
    const newMessageMargin = parseInt(newMessageStyles.marginBottom)
    const newMessageHeight = $newMessage.offsetHeight + newMessageMargin

    // Visible height
    const visibleHeight = $messages.offsetHeight

    // Height of messages container
    const containerHeight = $messages.scrollHeight

    // How far have I scrolled?
    const scrollOffset = $messages.scrollTop + visibleHeight

    if (containerHeight - newMessageHeight <= scrollOffset) {
        $messages.scrollTop = $messages.scrollHeight
    }
}

const formatTime = (createdAt) => {
    const time = moment(createdAt)
    return time.isSame(moment(), 'day') ? time.format('h:mm a') : time.format('MMM D, h:mm a')
}

const renderMessage = (message) => {
    const html = Mustache.render(messageTemplate, {
        username: message.username,
        message: message.text,
        createdAt: formatTime(message.createdAt)
    })
    $messages.insertAdjacentHTML('beforeend', html)
}

const renderLocationMessage = (message) => {
    const html = Mustache.render(locationMessageTemplate, {
        username: message.username,
        url: message.url,
        createdAt: formatTime(message.createdAt)
    })
    $messages.insertAdjacentHTML('beforeend', html)
}

socket.on('message', (message) => {
    renderMessage(message)
    autoscroll()
})

socket.on('locationMessage', (message) => {
    renderLocationMessage(message)
    autoscroll()
})

// Sent on every join, including rejoining after a dropped connection
socket.on('history', (messages) => {
    // Keep what is on screen if the server restarted and has no history
    if (messages.length === 0) {
        return
    }

    // Replace rather than append, so a rejoin doesn't show messages twice
    $messages.innerHTML = ''
    messages.forEach((message) => {
        if (message.url) {
            renderLocationMessage(message)
        } else {
            renderMessage(message)
        }
    })
    $messages.scrollTop = $messages.scrollHeight
})

socket.on('roomData', ({ room, users }) => {
    const html = Mustache.render(sidebarTemplate, {
        room: `${room.replace(/\b[a-z]/g, (letter) => letter.toUpperCase())}`,
        users
    })
    document.querySelector('#sidebar').innerHTML = html
    document.querySelector('#room-select').value = room
    currentRoom = room
})

document.querySelector('#sidebar').addEventListener('change', (e) => {
    if (e.target.id !== 'room-select') {
        return
    }

    socket.emit('join', { username, room: e.target.value }, (error) => {
        if (error) {
            alert(error)
            e.target.value = currentRoom
            return
        }

        $messages.innerHTML = ''
    })
})

$messageForm.addEventListener('submit', (e) => {

    e.preventDefault()

    $messageFormButton.setAttribute('disabled', 'disabled')

    const message = e.target.elements.message.value

    socket.timeout(ackTimeout).emit('sendMessage', message, (timeoutError, error) => {
        $messageFormButton.removeAttribute('disabled')
        $messageFormInput.focus()

        if (timeoutError) {
            return alert('No response from the server. Your message may not have been sent.')
        }

        if (error) {
            return alert(error)
        }

        $messageFormInput.value = ''
        console.log('Message delivered!')
    })
})

$sendLocationButton.addEventListener('click', () => {
    if (!navigator.geolocation) {
        return alert('Geolocation is not supported by your browser.')
    }

    $sendLocationButton.setAttribute('disabled', 'disabled')

    navigator.geolocation.getCurrentPosition((position) => {
        //console.log(position)
        socket.timeout(ackTimeout).emit('sendLocation', {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
        }, (timeoutError, error) => {
            $sendLocationButton.removeAttribute('disabled')

            if (timeoutError) {
                return alert('No response from the server. Your location may not have been shared.')
            }

            if (error) {
                return alert(error)
            }

            console.log('Location shared!')
        })
    }, (error) => {
        $sendLocationButton.removeAttribute('disabled')
        alert(`Unable to get your location: ${error.message}`)
    })
})

let rejoinTimer

const joinRoom = (attempt = 1) => {
    socket.emit('join', { username, room: currentRoom || room }, (error) => {
        if (!error) {
            return
        }

        // After a dropped connection, the server can hold our username until the old socket times out
        if (currentRoom && attempt < maxRejoinAttempts) {
            rejoinTimer = setTimeout(() => joinRoom(attempt + 1), rejoinDelay)
            return
        }

        alert(error)
        location.href = '/'
    })
}

// Runs on the first connection and on every reconnection
socket.on('connect', () => {
    clearTimeout(rejoinTimer)
    joinRoom()
})

socket.on('disconnect', () => {
    clearTimeout(rejoinTimer)
})