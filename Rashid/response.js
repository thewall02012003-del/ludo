    document.addEventListener('DOMContentLoaded', function() {
      // Update game state to include consecutive sixes counter
      const gameState = {
        currentPlayer: 'red',
        diceValue: 0,
        consecutiveSixes: 0,
        extraMoveForCapture: false,
        playerStartPositions: {
          red: 1,
          green: 14,
          yellow: 27,
          blue: 40
        },
        playerHomePaths: {
          red: [101, 102, 103, 104, 105],    // R1 -> R5
          green: [201, 202, 203, 204, 205],  // G1 -> G5
          blue: [301, 302, 303, 304, 305],   // B1 -> B5
          yellow: [401, 402, 403, 404, 405]   // Y1 -> Y5
        },
        tokens: {
          red: Array(4).fill('home'),
          green: Array(4).fill('home'),
          yellow: Array(4).fill('home'),
          blue: Array(4).fill('home')
        },
        previousPositions: {
          red: [],
          green: [],
          yellow: [],
          blue: []
        },
        activePlayers: ['red', 'green', 'yellow', 'blue'],  // Changed order to match player numbers
        finishedPlayers: []
      };

      const SPECIAL_POSITIONS = {
        redEntry: 1,      // Red starts from position 1
        greenEntry: 14,   // Green starts from position 14
        yellowEntry: 27,  // Yellow starts from position 27
        blueEntry: 40,    // Blue starts from position 40
        
        redToHome: 51,    // After 51, red moves to home path
        greenToHome: 12,  // After 12, green moves to home path
        yellowToHome: 25, // After 25, yellow moves to home path
        blueToHome: 38,   // After 38, blue moves to home path
        
        safePositions: [9, 22, 35, 48],  // Star positions
        startPositions: [1, 14, 27, 40]  // Starting positions
      };

      const HOME_THRESHOLDS = {
        red: 51,
        green: 12,
        blue: 38,
        yellow: 25
      };

      const HOME_PATH_CELLS = {
        red: ['R1', 'R2', 'R3', 'R4', 'R5'],
        green: ['G1', 'G2', 'G3', 'G4', 'G5'],
        blue: ['B1', 'B2', 'B3', 'B4', 'B5'],
        yellow: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5']
      };

      // DOM elements
      const startGameBtn = document.getElementById('start-game');
      const rollDiceBtn = document.getElementById('roll-dice');
      const gameMessage = document.getElementById('game-message');
      const diceElement = document.getElementById('dice');
      const board = document.querySelector('.board');

      // Add this to your existing JavaScript, inside the DOMContentLoaded event listener
      const playerCountSelect = document.getElementById('playerCount');

      function initializeTokens() {
        const tokens = document.querySelectorAll('.token');
        tokens.forEach(token => {
          token.addEventListener('click', handleTokenClick);
        });
      }

      function handleTokenClick(event) {
        if (gameState.extraMoveForCapture) return;
        
        const token = event.target;
        const player = token.dataset.player;
        const tokenIndex = parseInt(token.dataset.token) - 1;

        if (player !== gameState.currentPlayer) {
          gameMessage.textContent = "It's not your turn!";
          return;
        }

        if (gameState.diceValue === 0) {
          gameMessage.textContent = "Please roll the dice first!";
          return;
        }

        const currentPosition = gameState.tokens[player][tokenIndex];

        // Handle different token movement scenarios
        if (gameState.diceValue === 6 && currentPosition === 'home') {
          moveTokenOutOfHome(token, player, tokenIndex);
        } else if (currentPosition !== 'home') {
          moveTokenOnBoard(token, player, tokenIndex);
        } else {
          gameMessage.textContent = "You need a 6 to move this token out!";
        }
      }

      function moveTokenOutOfHome(token, player, tokenIndex) {
        const startPosition = gameState.playerStartPositions[player];
        const targetCell = findCellByNumber(startPosition);

        if (!targetCell) {
          console.error('Target cell not found!');
          return;
        }

        // Create and position token clone
        const tokenClone = token.cloneNode(true);
        tokenClone.classList.add('in-play');
        tokenClone.dataset.player = player;
        tokenClone.dataset.token = tokenIndex + 1;
        tokenClone.addEventListener('click', handleTokenClick);

        const cellRect = targetCell.getBoundingClientRect();
        const boardRect = board.getBoundingClientRect();

        tokenClone.style.position = 'absolute';
        tokenClone.style.left = `${cellRect.left - boardRect.left + (cellRect.width/2)}px`;
        tokenClone.style.top = `${cellRect.top - boardRect.top + (cellRect.height/2)}px`;
        tokenClone.style.width = '25px';
        tokenClone.style.height = '25px';
        tokenClone.style.margin = '0';
        tokenClone.style.transform = 'translate(-50%, -50%)';
        tokenClone.style.zIndex = '1000';

        board.appendChild(tokenClone);

        // Update game state
        gameState.tokens[player][tokenIndex] = startPosition;
        
        // Hide original token in home base
        token.style.visibility = 'hidden';

        // Reset dice value and handle turn
        gameState.diceValue = 0;
        
        // If it was a six, allow another roll
        if (gameState.consecutiveSixes > 0) {
          gameMessage.textContent = "You got a 6! Roll again!";
        } else {
          moveToNextPlayer();
        }
      }

      function isSafePosition(position) {
        return SPECIAL_POSITIONS.safePositions.includes(position) || 
               SPECIAL_POSITIONS.startPositions.includes(position);
      }

      function moveTokenOnBoard(token, player, tokenIndex) {
        const currentPosition = gameState.tokens[player][tokenIndex];
        let newPosition;
        
        // If token is already in the home path, move it along the home path:
        if (typeof currentPosition === 'string' && isHomePathValue(player, currentPosition)) {
          newPosition = moveAlongHomePath(player, currentPosition, gameState.diceValue);
        }
        // Otherwise, if the move from the main track crosses the threshold:
        else if (shouldEnterHomePath(player, currentPosition, gameState.diceValue)) {
          newPosition = enterHomePathFromMain(player, currentPosition, gameState.diceValue);
        } else {
          newPosition = calculateNewPosition(player, currentPosition, gameState.diceValue);
        }

        // If no valid new position, do not proceed.
        if (!newPosition) return;

        // Check if the token has reached the center (victory condition):
        if (newPosition === "center") {
          handleTokenVictory(token, player, tokenIndex);
          return;
        }
        
        const targetCell = findCellByNumber(newPosition);
        if (!targetCell) return;

        // Retrieve the token element (either original or clone)
        const tokenElement = token.classList.contains('in-play') ? 
          token : 
          document.querySelector(`.token.in-play[data-player="${player}"][data-token="${tokenIndex + 1}"]`);

        if (!tokenElement) {
          console.error('Token element not found');
          return;
        }
        
        // (Optional) Only attempt capturing if the token is still on the main track.
        if (!(typeof currentPosition === 'string' && isHomePathValue(player, currentPosition))) {
          const opponentTokens = getOpponentTokensAtPosition(newPosition, player);
          const didCapture = opponentTokens.length > 0 && !isSafePosition(newPosition);
          if (didCapture) {
            opponentTokens.forEach(captureToken);
            gameState.extraMoveForCapture = true;
          }
        }
        
        // Update the token's visual position
        positionTokenOnCell(tokenElement, targetCell);
        
        // Update game state with the new position
        gameState.tokens[player][tokenIndex] = newPosition;

        // If token reached center, handle victory.
        if (newPosition === "center") {
          handleTokenVictory(tokenElement, player, tokenIndex);
          return;
        }

        // Proceed with post-move logic (which will change turn, etc.)
        handlePostMoveLogic(gameState.extraMoveForCapture);
      }

      function calculateNewPosition(player, currentPosition, diceValue) {
        // Convert position to number if it's a string
        const current = parseInt(currentPosition);
        let newPosition = current + diceValue;
        
        // Handle wrap-around (assuming 52 positions total)
        if (newPosition > 52) {
            newPosition = newPosition - 52;
        }
        
        return newPosition;
      }

      function handlePostMoveLogic(didCapture = false) {
        if (didCapture) {
          gameMessage.textContent = `${gameState.currentPlayer.toUpperCase()} gets another move after capturing!`;
          gameState.diceValue = 0;
          return;
        }
        
        // When a dice roll of 6 occurs, we simply check the count already maintained by handleDiceRoll.
        if (gameState.diceValue === 6) {
          if (gameState.consecutiveSixes === 3) {
            handleThreeSixes();
          } else {
            gameMessage.textContent = `${gameState.currentPlayer.toUpperCase()} rolled a 6! Roll again.`;
            gameState.diceValue = 0;
          }
        } else {
          gameState.diceValue = 0;
          gameState.consecutiveSixes = 0;
          moveToNextPlayer();
        }
      }

      function handleThreeSixes() {
        gameMessage.textContent = "Three sixes in a row! All moves cancelled!";
        
        // Revert to positions before the first six
        revertToStoredPositions();
        
        // Reset counters
        gameState.consecutiveSixes = 0;
        gameState.diceValue = 0;
        
        // Move to next player
        setTimeout(() => {
          moveToNextPlayer();
        }, 2000);
      }

      function storePreviousPositions() {
        if (gameState.consecutiveSixes === 0) {
          // Only store positions before first six
          Object.keys(gameState.tokens).forEach(player => {
            gameState.previousPositions[player] = [...gameState.tokens[player]];
          });
        }
      }

      // Updated revertToStoredPositions to revert only the current player's tokens
      function revertToStoredPositions() {
        const currentPlayer = gameState.currentPlayer;
        const prevPositions = gameState.previousPositions[currentPlayer];
        // For each token of the current player, if its position has changed since the chain began,
        // revert it to the stored snapshot.
        gameState.tokens[currentPlayer].forEach((currentPos, index) => {
          if (currentPos !== prevPositions[index]) {
            // Revert the game state for only this token.
            gameState.tokens[currentPlayer][index] = prevPositions[index];

            // Remove any in-play clone for this token.
            const tokenClone = document.querySelector(
              `.token.in-play[data-player="${currentPlayer}"][data-token="${index + 1}"]`
            );
            if (tokenClone) {
              tokenClone.remove();
            }

            // If the token should revert to its base ('home'), ensure the original token is visible.
            if (prevPositions[index] === 'home') {
              const homeToken = document.querySelector(
                `.home-square .token[data-player="${currentPlayer}"][data-token="${index + 1}"]`
              );
              if (homeToken) {
                homeToken.style.visibility = 'visible';
              }
            } else {
              // Otherwise, the token should remain on the board.
              // Hide the original home token (if any) and re-add a token clone at the stored board position.
              const homeToken = document.querySelector(
                `.home-square .token[data-player="${currentPlayer}"][data-token="${index + 1}"]`
              );
              if (homeToken) {
                homeToken.style.visibility = 'hidden';
              }
              const targetCell = findCellByNumber(prevPositions[index]);
              if (targetCell) {
                const newTokenClone = document.createElement('div');
                // IMPORTANT: Add the player's token color class (e.g. "yellow-token", "red-token", etc.)
                newTokenClone.classList.add('token', 'in-play', `${currentPlayer}-token`);
                newTokenClone.dataset.player = currentPlayer;
                newTokenClone.dataset.token = index + 1;
                newTokenClone.style.width = '25px';
                newTokenClone.style.height = '25px';
                newTokenClone.style.position = 'absolute';
                newTokenClone.style.transform = 'translate(-50%, -50%)';
                // IMPORTANT: Attach the click event listener so the reverted token is interactive.
                newTokenClone.addEventListener('click', handleTokenClick);
                // Position the token correctly within the cell.
                positionTokenOnCell(newTokenClone, targetCell);
                board.appendChild(newTokenClone);
              }
            }
          }
        });
      }

      // New helper function to check if a move is valid for a token
      function isMoveValid(player, pos, diceValue) {
        if (pos === 'home') {
          return diceValue === 6;
        }
        if (pos === 'center') {
          return false;
        }
        if (typeof pos === 'number') {
          const threshold = HOME_THRESHOLDS[player];
          // If the token is on the main board and the move takes it past the threshold,
          // ensure that the overshoot does not exceed the length of the home path.
          if (pos < threshold && pos + diceValue > threshold) {
            const overshoot = pos + diceValue - threshold;
            return overshoot <= HOME_PATH_CELLS[player].length;
          }
          return true;
        }
        if (typeof pos === 'string' && isHomePathValue(player, pos)) {
          const index = HOME_PATH_CELLS[player].indexOf(pos);
          // Valid if the dice roll produces a home path index that is within range (equals means center move)
          return (index + diceValue) <= HOME_PATH_CELLS[player].length;
        }
        return false;
      }

      // Updated checkValidMoves function to incorporate move validity for tokens on home paths
      function checkValidMoves() {
        const currentPlayer = gameState.currentPlayer;
        const currentTokens = gameState.tokens[currentPlayer];
        const moveable = currentTokens.some(pos => isMoveValid(currentPlayer, pos, gameState.diceValue));
        
        if (!moveable) {
          gameMessage.textContent = "No eligible moves available. Skipping turn...";
          setTimeout(() => {
            gameState.diceValue = 0;
            moveToNextPlayer();
          }, 1500);
          return;
        }
        
        if (gameState.diceValue === 6 && currentTokens.some(pos => pos === 'home')) {
          gameMessage.textContent = `${currentPlayer.toUpperCase()} rolled a 6! Roll ${gameState.consecutiveSixes} of 3 or move a token.`;
        } else {
          gameMessage.textContent = `${currentPlayer.toUpperCase()} rolled a ${gameState.diceValue}. Make your move.`;
        }
      }

      // Modify the resetGame function to handle player count
      function resetGame() {
        const playerCount = parseInt(playerCountSelect.value);
        
        // Reset all tokens to home
        Object.keys(gameState.tokens).forEach(player => {
          gameState.tokens[player] = Array(4).fill('home');
          gameState.previousPositions[player] = Array(4).fill('home');
        });
        
        // Set active players based on count
        switch(playerCount) {
          case 2:
            gameState.activePlayers = ['red', 'green'];
            break;
          case 3:
            gameState.activePlayers = ['red', 'green', 'blue'];
            break;
          case 4:
            gameState.activePlayers = ['red', 'green', 'blue', 'yellow'];
            break;
        }
        
        gameState.currentPlayer = 'red';
        gameState.diceValue = 0;
        gameState.consecutiveSixes = 0;
        gameState.finishedPlayers = [];
        
        // Hide/show player bases based on selection
        const allBases = document.querySelectorAll('.base');
        allBases.forEach(base => {
          const color = base.classList[1].split('-')[0]; // Get color from class name
          if (gameState.activePlayers.includes(color)) {
            base.style.opacity = '1';
            base.style.pointerEvents = 'auto';
          } else {
            base.style.opacity = '0.3';
            base.style.pointerEvents = 'none';
          }
        });
        
        // Remove any in-play tokens
        const inPlayTokens = document.querySelectorAll('.token.in-play');
        inPlayTokens.forEach(token => token.remove());
        
        // Show tokens in active bases
        const homeTokens = document.querySelectorAll('.home-square .token');
        homeTokens.forEach(token => {
          const player = token.dataset.player;
          if (gameState.activePlayers.includes(player)) {
            token.style.visibility = 'visible';
            token.style.opacity = '1';
          } else {
            token.style.visibility = 'hidden';
            token.style.opacity = '0.3';
          }
        });
        
        updatePlayerTurnUI();
        gameMessage.textContent = "New game started! Red's turn to roll.";
      }

      // Add event listener for player count changes
      playerCountSelect.addEventListener('change', () => {
        resetGame();
      });

      function shouldEnterHomePath(player, currentPosition, diceValue) {
        const normalizedPos = getNormalizedPosition(player, currentPosition);
        // Use 50 as the effective threshold for all players.
        // If the progress plus diceValue exceeds 50, the token should enter the home path.
        return (normalizedPos + diceValue) > 50;
      }

      function enterHomePathFromMain(player, currentPosition, diceValue) {
        const normalizedPos = getNormalizedPosition(player, currentPosition);
        // Calculate the overshoot beyond 50; this determines the index into the player's home path.
        const overshoot = normalizedPos + diceValue - 50;
        if (overshoot > HOME_PATH_CELLS[player].length) {
          gameMessage.textContent = "Dice roll exceeds home path length. Move not possible.";
          return currentPosition; // invalid move; remain in place
        }
        return HOME_PATH_CELLS[player][overshoot - 1];
      }

      function moveAlongHomePath(player, currentPosition, diceValue) {
        // When a token is already in the home path, move it forward.
        let index = HOME_PATH_CELLS[player].indexOf(currentPosition);
        let newIndex = index + diceValue;
        
        if (newIndex < HOME_PATH_CELLS[player].length) {
          // Normal move within the home path.
          return HOME_PATH_CELLS[player][newIndex];
        } else if (newIndex === HOME_PATH_CELLS[player].length) {
          // Exactly enough to move into the victory square.
          return "center";
        } else {
          // Roll is too high: do not move.
          gameMessage.textContent = "Exact dice roll required to move into victory square!";
          return;
        }
      }

      function getOpponentTokensAtPosition(position, currentPlayer) {
        const targetCell = findCellByNumber(position);
        if (!targetCell) return [];
        const targetRect = targetCell.getBoundingClientRect();
        const opponentTokens = [];
        // Look only among tokens in play (clones)
        const allTokens = document.querySelectorAll('.token.in-play');
        
        allTokens.forEach(token => {
          const tokenPlayer = token.dataset.player;
          // Only want opponent tokens
          if (tokenPlayer === currentPlayer) return;
          
          const tokenRect = token.getBoundingClientRect();
          // Compute the centers
          const tokenCenterX = tokenRect.left + tokenRect.width / 2;
          const tokenCenterY = tokenRect.top + tokenRect.height / 2;
          const cellCenterX = targetRect.left + targetRect.width / 2;
          const cellCenterY = targetRect.top + targetRect.height / 2;
          
          // Lower the tolerance to 7px to avoid capturing tokens that only slightly overlap
          if (Math.abs(tokenCenterX - cellCenterX) < 7 && Math.abs(tokenCenterY - cellCenterY) < 7) {
            opponentTokens.push({
              element: token,
              player: tokenPlayer,
              index: parseInt(token.dataset.token) - 1
            });
          }
        });
        
        return opponentTokens;
      }

      function captureToken(tokenInfo) {
        const { element, player, index } = tokenInfo;
        
        // Add capture animation class
        element.classList.add('captured');
        
        // Remove token after animation
        setTimeout(() => {
          element.remove();
          
          // Show original token in home base
          const homeToken = document.querySelector(
            `.home-square .token[data-player="${player}"][data-token="${index + 1}"]`
          );
          if (homeToken) {
            homeToken.style.visibility = 'visible';
          }
          
          // Update game state
          gameState.tokens[player][index] = 'home';
        }, 500); // Match this with your capture animation duration
        
        // Show capture message
        gameMessage.textContent = `Captured ${player}'s token!`;
      }

      function positionTokenOnCell(token, cell) {
        const cellRect = cell.getBoundingClientRect();
        const boardRect = board.getBoundingClientRect();
        
        // Get position number from cell
        const cellNumber = cell.querySelector('.cell-number');
        const positionNumber = cellNumber ? parseInt(cellNumber.textContent) : 0;
        
        token.style.position = 'absolute';
        token.style.left = `${cellRect.left - boardRect.left + (cellRect.width/2)}px`;
        token.style.top = `${cellRect.top - boardRect.top + (cellRect.height/2)}px`;
        token.style.width = '25px';
        token.style.height = '25px';
        token.style.margin = '0';
        token.style.transform = 'translate(-50%, -50%)';
        
        // Set z-index based on position
        if (isSafePosition(positionNumber)) {
          token.style.zIndex = '1001'; // Higher z-index for safe positions
        } else {
          token.style.zIndex = '1000';
        }
      }

      function findCellByNumber(number) {
        const cells = document.querySelectorAll('.cell');
        return Array.from(cells).find(cell => {
          const cellNumber = cell.querySelector('.cell-number');
          return cellNumber && cellNumber.textContent.trim() === number.toString();
        });
      }

      function hasTokenReachedEndOfHomePath(player, position) {
        const homePath = gameState.playerHomePaths[player];
        return position > homePath[homePath.length - 1];
      }

      // Modify moveToNextPlayer to respect player count
      function moveToNextPlayer() {
        gameState.consecutiveSixes = 0;
        const currentIndex = gameState.activePlayers.indexOf(gameState.currentPlayer);
        gameState.currentPlayer = gameState.activePlayers[(currentIndex + 1) % gameState.activePlayers.length];
        updatePlayerTurnUI();
        gameMessage.textContent = `${gameState.currentPlayer.toUpperCase()}'s turn`;
        updateEligibleTokens();
      }

      function updatePlayerTurnUI() {
        // Update the original player info boxes
        const playerInfos = document.querySelectorAll('.player-info');
        playerInfos.forEach(info => {
          info.classList.remove('player-turn');
          if (info.querySelector('.player-name').textContent.toLowerCase().includes(gameState.currentPlayer)) {
            info.classList.add('player-turn');
          }
        });
        
        // Update the mobile color indicator
        const indicator = document.querySelector('.current-player-indicator');
        if (indicator) {
          // Set the background color based on current player
          switch(gameState.currentPlayer) {
            case 'red':
              indicator.style.backgroundColor = 'var(--red-color)';
              break;
            case 'green':
              indicator.style.backgroundColor = 'var(--green-color)';
              break;
            case 'yellow':
              indicator.style.backgroundColor = 'var(--yellow-color)';
              break;
            case 'blue':
              indicator.style.backgroundColor = 'var(--blue-color)';
              break;
          }
        }
      }

      function rollDice() {
        if (gameState.diceValue !== 0) {
          gameMessage.textContent = "Please make a move before rolling again!";
          return;
        }
        
        // Clear the extra move flag so tokens become clickable after a capture extra move.
        gameState.extraMoveForCapture = false;

        diceElement.classList.add('rolling');
        diceElement.textContent = '...';
        rollDiceBtn.disabled = true;
        
        // Store current positions before rolling
        storePreviousPositions();
        
        setTimeout(() => {
          const diceValue = Math.floor(Math.random() * 6) + 1;
          gameState.diceValue = diceValue;
          diceElement.textContent = diceValue;
          diceElement.classList.remove('rolling');
          rollDiceBtn.disabled = false;

          handleDiceRoll(diceValue);
        }, 1000);
      }

      function handleDiceRoll(diceValue) {
        if (diceValue === 6) {
          gameState.consecutiveSixes++;
          
          if (gameState.consecutiveSixes === 3) {
            handleThreeSixes();
            return;
          }
          
          gameMessage.textContent = `${gameState.currentPlayer.toUpperCase()} rolled a 6! Roll ${gameState.consecutiveSixes} of 3 or move a token.`;
          checkValidMoves();
          updateEligibleTokens();
        } else {
          gameState.consecutiveSixes = 0;
          checkValidMoves();
          updateEligibleTokens();
        }
      }

      function handleTokenVictory(token, player, tokenIndex) {
        // Mark the token as having reached the center (victory square)
        gameState.tokens[player][tokenIndex] = "center";
        
        // Reposition the token to the center container (victory square)
        const centerCell = document.querySelector('.center-container');
        if (centerCell) {
          positionTokenOnCell(token, centerCell);
        }
        
        // If all tokens for this player have reached the victory square
        if (gameState.tokens[player].every(pos => pos === "center")) {
          // If not already marked finished, record the player's finishing position.
          if (!gameState.finishedPlayers.includes(player)) {
            gameState.finishedPlayers.push(player);
            // Remove the finished player from activePlayers.
            gameState.activePlayers = gameState.activePlayers.filter(p => p !== player);
            gameMessage.textContent = `${player.toUpperCase()} finished in position ${gameState.finishedPlayers.length}!`;
          }
          
          // If only one active player remains, finish the game.
          if (gameState.activePlayers.length === 1) {
            const lastPlayer = gameState.activePlayers[0];
            gameState.finishedPlayers.push(lastPlayer);
            gameMessage.textContent += ` ${lastPlayer.toUpperCase()} gets last place!`;
            setTimeout(() => {
              resetGame();
            }, 3000);
            return;
          }
          
          // Otherwise, continue play with the remaining players.
          gameState.diceValue = 0;
          moveToNextPlayer();
          return;
        } else {
          gameMessage.textContent = "Token reached victory square!";
          gameState.diceValue = 0;
        }
      }

      function updateEligibleTokens() {
        // First, remove the eligible class from all in-play tokens and disable their pointer events
        document.querySelectorAll('.token.in-play').forEach(token => {
          token.classList.remove('eligible');
          token.style.zIndex = 1000;
          token.style.pointerEvents = 'none'; // Disable clicks on non-eligible tokens
        });
        
        // Now, add the eligible class and reset pointer events for current player's tokens
        const currentTokens = document.querySelectorAll(`.token.in-play[data-player="${gameState.currentPlayer}"]`);
        currentTokens.forEach(token => {
          const tokenIndex = parseInt(token.dataset.token) - 1;
          const pos = gameState.tokens[gameState.currentPlayer][tokenIndex];
          // A token is eligible if it's already in play or if it's in the home base and a 6 was rolled
          if (pos !== 'home' || (pos === 'home' && gameState.diceValue === 6)) {
            token.classList.add('eligible');
            token.style.zIndex = 2000; // Bring the eligible token to the front
            token.style.pointerEvents = 'auto'; // Ensure it can be clicked
          }
        });
      }

      function isTokenOnHomePath(player, position) {
        // Token positions in home paths are 101+ for red, 201+ for green, etc.
        // So if position is less than 100, it is not on the home path.
        return position >= 100;
      }

      function isHomePathValue(player, pos) {
        // Returns true if the stored position (a string) is one of the home path cells.
        return HOME_PATH_CELLS[player].includes(pos);
      }

      function getNormalizedPosition(player, pos) {
        const start = gameState.playerStartPositions[player];
        // Normalize the numeric position relative to the player's start.
        // This produces a value from 0 to 51 indicating how far the token has advanced.
        return ((parseInt(pos) - start + 52) % 52);
      }

      // Event listeners
      rollDiceBtn.addEventListener('click', rollDice);
      startGameBtn.addEventListener('click', resetGame);
      
      // Initialize the game
      initializeTokens();
    });

    function showUPIPopup() {
      document.getElementById('upiPopup').classList.add('show');
      document.getElementById('overlay').classList.add('show');
    }

    function hideUPIPopup() {
      document.getElementById('upiPopup').classList.remove('show');
      document.getElementById('overlay').classList.remove('show');
    }

    function copyUPI(upiId) {
      navigator.clipboard.writeText(upiId).then(() => {
        const notification = document.getElementById('copyNotification');
        notification.style.display = 'block';
        
        // Hide after 3 seconds
        setTimeout(() => {
          notification.style.display = 'none';
        }, 3000);
        
      }).catch(err => {
        console.error('Failed to copy UPI ID:', err);
        alert('Failed to copy UPI ID. Please copy it manually.');
      });
    }
