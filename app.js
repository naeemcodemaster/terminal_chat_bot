import Groq from "groq-sdk";
import { configDotenv } from "dotenv";
import { tavily } from "@tavily/core";
import readline from "readline";

configDotenv();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });

async function webSearch({ query }) {
  const response = await tvly.search(query);
  return response.results[0]?.content || "No results found";
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function askUser(prompt) {
  return new Promise((resolve) => rl.question(prompt, resolve));
}

async function main() {
  const messages = [
    {
      role: "system",
      content:
        "You are a helpful assistant that can use the 'webSearch' tool to look up live information.",
    },
  ];

  console.log("💬 Chat started! Ask me anything (type 'exit' to quit)\n");

  while (true) {
    const userInput = await askUser("👤 You: ");

    // 🛑 Exit condition
    if (["exit", "quit"].includes(userInput.trim().toLowerCase())) {
      console.log("👋 Exiting chat. Goodbye!");
      break;
    }

    // ➕ Add user message to chat history
    messages.push({ role: "user", content: userInput });

    // 💬 Get AI completion
    const completion = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      temperature: 0,
      messages,
      tools: [
        {
          type: "function",
          function: {
            name: "webSearch",
            description: "Search the web for real-time information.",
            parameters: {
              type: "object",
              properties: {
                query: { type: "string", description: "The search query." },
              },
              required: ["query"],
            },
          },
        },
      ],
      tool_choice: "auto",
    });

    const message = completion.choices[0].message;
    messages.push(message);

    // 🧰 If model calls a tool
    if (message.tool_calls) {
      for (const toolCall of message.tool_calls) {
        if (toolCall.function.name === "webSearch") {
          const args = JSON.parse(toolCall.function.arguments);
          const result = await webSearch(args);
          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: result,
          });
        }
      }

      // 🧠 Call model again with tool result
      const followUp = await groq.chat.completions.create({
        model: "llama-3.3-70b-versatile",
        temperature: 0,
        messages,
      });

      const finalMessage = followUp.choices[0].message;
      messages.push(finalMessage);
      console.log("🤖 AI:", finalMessage.content, "\n");
    } else {
      console.log("🤖 AI:", message.content, "\n");
    }
  }

  rl.close();
}

main().catch(console.error);
