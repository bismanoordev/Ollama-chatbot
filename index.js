const axios = require("axios");
const readline = require("readline");

// Ollama API configuration
const OLLAMA_API = process.env.OLLAMA_HOST || "http://localhost:11434";
let modelName = process.env.OLLAMA_MODEL || "llama3.2";

// Create readline interface for terminal input/output
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: "You: ",
});

// Chat history store karne ke liye
let chatHistory = [];

function printHelp() {
  console.log("Commands:");
  console.log("  /help            Show this help");
  console.log("  /model <name>    Switch model");
  console.log("  clear            Clear terminal and history");
  console.log("  exit             Quit chatbot\n");
}

// Function to get response from Ollama
async function getOllamaResponse(prompt) {
  try {
    // Add user message to history
    chatHistory.push({ role: "user", content: prompt });

    const response = await axios.post(
      `${OLLAMA_API}/api/chat`,
      {
        model: modelName,
        messages: chatHistory,
        stream: false, // Agar streaming chahiye to true karein
      },
      {
        timeout: 120000,
      },
    );

    // Add assistant response to history
    const assistantMessage = response.data.message;
    chatHistory.push(assistantMessage);

    return assistantMessage.content;
  } catch (error) {
    console.error("Error:", error.message);
    return "Sorry, I encountered an error. Please try again.";
  }
}

// Streaming response ke saath (advanced)
async function getOllamaResponseStream(prompt) {
  try {
    chatHistory.push({ role: "user", content: prompt });

    const response = await axios.post(
      `${OLLAMA_API}/api/chat`,
      {
        model: modelName,
        messages: chatHistory,
        stream: true,
      },
      {
        responseType: "stream",
        timeout: 0,
      },
    );

    let fullResponse = "";

    return new Promise((resolve, reject) => {
      response.data.on("data", (chunk) => {
        const lines = chunk
          .toString()
          .split("\n")
          .filter((line) => line.trim());

        for (const line of lines) {
          try {
            const parsed = JSON.parse(line);
            if (parsed.message?.content) {
              process.stdout.write(parsed.message.content);
              fullResponse += parsed.message.content;
            }
          } catch (e) {
            // Ignore parsing errors for incomplete chunks
          }
        }
      });

      response.data.on("end", () => {
        console.log(); // New line after streaming
        chatHistory.push({ role: "assistant", content: fullResponse });
        resolve(fullResponse);
      });

      response.data.on("error", (err) => {
        reject(err);
      });
    });
  } catch (error) {
    console.error("Stream Error:", error.message);
    return "Sorry, I encountered an error.";
  }
}

// Clear screen function
function clearScreen() {
  console.clear();
  console.log('Ollama Chatbot - Type "exit" to quit\n');
}

// Main chat loop
async function startChat() {
  clearScreen();

  // Ask for streaming preference
  rl.question("Enable streaming? (y/n): ", async (streamPref) => {
    const useStreaming = streamPref.toLowerCase() === "y";

    console.log(`\nUsing model: ${modelName}`);
    console.log('Type your messages and press Enter (type "exit" to quit)');
    printHelp();

    rl.prompt();

    rl.on("line", async (input) => {
      const trimmedInput = input.trim();

      if (trimmedInput.toLowerCase() === "exit") {
        console.log("Goodbye! 👋");
        rl.close();
        return;
      }

      if (trimmedInput.toLowerCase() === "clear") {
        chatHistory = [];
        clearScreen();
        printHelp();
        rl.prompt();
        return;
      }

      if (trimmedInput.toLowerCase() === "/help") {
        printHelp();
        rl.prompt();
        return;
      }

      if (trimmedInput.toLowerCase().startsWith("/model ")) {
        const nextModel = trimmedInput.slice(7).trim();
        if (!nextModel) {
          console.log(
            "Please provide a model name, for example: /model llama3.2\n",
          );
          rl.prompt();
          return;
        }

        modelName = nextModel;
        chatHistory = [];
        console.log(`Switched to model: ${modelName}. Chat history reset.\n`);
        rl.prompt();
        return;
      }

      if (trimmedInput) {
        console.log("Bot: ");

        if (useStreaming) {
          await getOllamaResponseStream(trimmedInput);
        } else {
          const response = await getOllamaResponse(trimmedInput);
          console.log(response);
        }

        console.log(); // Empty line for readability
      }

      rl.prompt();
    });

    rl.on("close", () => {
      process.exit(0);
    });
  });
}

// Error handling
process.on("unhandledRejection", (error) => {
  console.error("Unhandled Rejection:", error);
});

function printMissingModelMessage() {
  console.error("❌ No local Ollama models found.");
  console.log("Download one with: ollama pull llama3.2");
  console.log(
    "If 'ollama' is not recognized in this terminal, reopen PowerShell or run C:\\Users\\Hp\\AppData\\Local\\Programs\\Ollama\\ollama.exe pull llama3.2",
  );
}

// Start the chatbot
console.log("Starting Ollama Chatbot...");
// Check if Ollama is running
axios
  .get(`${OLLAMA_API}/api/tags`)
  .then((response) => {
    const models = response.data.models || [];

    if (models.length === 0) {
      printMissingModelMessage();
      process.exit(1);
    }

    const modelExists = models.some((item) => item.name === modelName);

    if (!modelExists && models.length > 0) {
      modelName = models[0].name;
      console.log(`Requested model not found. Falling back to: ${modelName}`);
    }

    console.log("✅ Connected to Ollama successfully!\n");
    startChat();
  })
  .catch((error) => {
    console.error(
      "❌ Cannot connect to Ollama. Make sure Ollama is running on port 11434",
    );
    console.log('Run "ollama serve" in terminal to start Ollama');
    process.exit(1);
  });
