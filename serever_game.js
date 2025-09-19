const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');
const cors = require("cors");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const hostname = '192.168.50.137';  // Listen on the specific IP address
const port = 3000;


let gameState = null; // Store selected mode and level

// CORS options
const corsOptions = {
    origin: "*",  // Allow all origins for development
};
app.use(cors(corsOptions));

// Serve static files (HTML, CSS, JS) from the 'public' directory
app.use(express.static('public'));

// // Define the folder for images
// const folder_name = '/avatar_aang';

// New: Serve the mode selection page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public/mode_selection.html'));
});
app.get('/game', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'button_game.html'));  // Serve test4.html when /game is accessed
});

// Endpoint to get the list of images
app.get('/images/:mode', (req, res) => {
    const folder_name = req.params.mode; // Get mode from the request
    console.log('Requested folder name:', folder_name); // Debug log

    // Construct the directory path
    const directoryPath = path.join(__dirname, 'public', folder_name);
    console.log('Directory path:', directoryPath); // Debug log

    fs.readdir(directoryPath, (err, files) => {
        if (err) {
            console.error('Error reading directory:', err);
            return res.status(500).send('Unable to scan directory');
        }
        res.json(files);  // Send the list of image files to the client
    });
});

// Store each player's selected picture
let playerSelections = {};
let connectedSocketsCount = 0;
// Handle connection from players
io.on('connection', (socket) => {
    console.log('A player connected:', socket.id);
    connectedSocketsCount++;
    io.emit('playerArrived')
    console.log('Connected sockets count:', connectedSocketsCount);
    // Send game state to player if already set
    if (gameState) {
        socket.emit('gameState', gameState);
    }
    // Listen for game settings from the first player
    socket.on('setGameState', (state) => {
        if (!gameState) {
            gameState = state;
            socket.broadcast.emit('enablePage', gameState)
            socket.broadcast.emit('gameState', gameState); // Notify the second player
        }
    });
    socket.on('changeModeInitiated', () => {
        console.log('hey')
        gameState = null;
        // Notify all other connected sockets to disable their pages
        socket.broadcast.emit('disablePage');
    });
    
    if (connectedSocketsCount === 2) {
        // Emit 'startGame' event to both players
        io.emit('globalstartGame', 'The game is starting now!');
    }
    else if (connectedSocketsCount === 1){

        io.emit('disconnectionAlert')
    }
    else{
        io.emit('tooMuchAlert')
    }

    // Send the shuffled images when the game starts
    // if (connectedSocketsCount == 2) {
        socket.on('startGame', (folder_name) => {
            // Read images from the directory when the game starts
            fs.readdir(path.join(__dirname, 'public/' + folder_name), (err, files) => {
                if (err) {
                    console.error('Error reading directory:', err);
                    socket.emit('error', 'Unable to load images.');
                    return;
                }

                const shuffledImages = shuffleImages(files); // Shuffle the images
                io.emit('setImages', shuffledImages); // Send the shuffled images to all players
            });
        });

        // Handle player selection of a secret picture
        socket.on('selectPicture', (image) => {
            playerSelections[socket.id] = image;
            console.log('Player selected:', image);
            console.log(playerSelections)
        });

        // Check the final guess
        socket.on('guess', (guessedImage) => {
            
            const opponentId = Object.keys(playerSelections).find(id => id !== socket.id);
            const opponentSelection = playerSelections[opponentId];
            if (guessedImage[0] === opponentSelection) {
                socket.emit('gameResult', 'Correct guess!');
            } else {
                socket.emit('gameResult', 'Wrong guess. Try again!');
            }
        });
    // }
    socket.on('disconnect', () => {
        console.log('A player disconnected:', socket.id);
        connectedSocketsCount--;
        delete playerSelections[socket.id]; // Clean up selections on disconnect  
        if (connectedSocketsCount === 2) {
            // Emit 'startGame' event to both players
            io.emit('extraPlayerDisconnect');
        }
        else if (connectedSocketsCount === 1) {
            io.emit('disconnectionAlert')
        }

    });
});

// Helper function to shuffle the images
function shuffleImages(images) {
    for (let i = images.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [images[i], images[j]] = [images[j], images[i]];
    }
    return images;
}

// Start the server
server.listen(port, hostname, () => {
    console.log(`Server running at http://${hostname}:${port}/`);
});
