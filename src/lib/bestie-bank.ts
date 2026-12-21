import type { BestieQuizQuestion } from "@/types/database";

export const BESTIE_QUESTION_CATEGORIES = [
  "🍕 Food & Drinks",
  "🎬 Movies & Music",
  "✨ Personal Favourites",
  "🛍️ Lifestyle & Fun",
  "💗 Friendship & Memories",
  "😂 Funny & Crazy",
  "🧠 Personality & Habits",
] as const;

export type BestieQuestionCategory =
  (typeof BESTIE_QUESTION_CATEGORIES)[number];

export interface BestieBankQuestion {
  id: string;
  category: BestieQuestionCategory;
  prompt: string;
  options: [string, string, string, string];
}

/**
 * 120 simple-English, best-friend-style questions:
 * - 60 Favourite-based (50%): Food & Drinks (16), Movies & Music (16), Personal Favourites (14), Lifestyle & Fun (14)
 * - 24 Friendship & Memories (20%)
 * - 18 Funny & Crazy (15%)
 * - 18 Personality & Habits (15%)
 */
export const BESTIE_GENZ_QUESTION_BANK: readonly BestieBankQuestion[] = [
  // ── 🍕 Food & Drinks (16) ──────────────────────────────────────────────
  {
    id: "food-1",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite food?",
    options: ["Biryani", "Pizza", "Pasta", "Noodles"],
  },
  {
    id: "food-2",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite ice cream flavour?",
    options: ["Chocolate", "Vanilla", "Mango", "Strawberry"],
  },
  {
    id: "food-3",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite chocolate?",
    options: ["Dairy Milk", "KitKat", "Snickers", "Ferrero Rocher"],
  },
  {
    id: "food-4",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite drink?",
    options: ["Cold coffee", "Masala chai", "Fresh juice", "Soft drink"],
  },
  {
    id: "food-5",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite street food?",
    options: ["Pani puri", "Momos", "Samosa", "Chaat"],
  },
  {
    id: "food-6",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite fast food?",
    options: ["Burger", "French fries", "Pizza", "Wrap"],
  },
  {
    id: "food-7",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite breakfast?",
    options: ["Dosa", "Paratha", "Toast & eggs", "Pancakes"],
  },
  {
    id: "food-8",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite late-night snack?",
    options: ["Maggi", "Chips", "Cookies", "Leftover pizza"],
  },
  {
    id: "food-9",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite dessert?",
    options: ["Brownie", "Gulab jamun", "Cheesecake", "Ice cream"],
  },
  {
    id: "food-10",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite pizza topping?",
    options: ["Extra cheese", "Corn", "Paneer", "Mushrooms"],
  },
  {
    id: "food-11",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite fruit?",
    options: ["Mango", "Watermelon", "Grapes", "Apple"],
  },
  {
    id: "food-12",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite place to eat out?",
    options: ["Local café", "Fast food joint", "Street stall", "Family restaurant"],
  },
  {
    id: "food-13",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite kind of tea or coffee?",
    options: ["Iced coffee", "Strong chai", "Hot latte", "Black coffee"],
  },
  {
    id: "food-14",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite movie snack?",
    options: ["Salted popcorn", "Caramel popcorn", "Nachos", "Samosa"],
  },
  {
    id: "food-15",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite type of food?",
    options: ["Spicy", "Sweet", "Salty", "Cheesy"],
  },
  {
    id: "food-16",
    category: "🍕 Food & Drinks",
    prompt: "What's my favourite milkshake flavour?",
    options: ["Oreo", "Chocolate", "Mango", "Strawberry"],
  },

  // ── 🎬 Movies & Music (16) ─────────────────────────────────────────────
  {
    id: "ent-1",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite movie type?",
    options: ["Comedy", "Action", "Romance", "Thriller"],
  },
  {
    id: "ent-2",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite kind of song?",
    options: ["Happy pop", "Sad songs", "Party beats", "Soft chill music"],
  },
  {
    id: "ent-3",
    category: "🎬 Movies & Music",
    prompt: "Who's my favourite kind of singer?",
    options: ["Romantic singer", "Rap artist", "Pop star", "Indie singer"],
  },
  {
    id: "ent-4",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite type of TV show?",
    options: ["Sitcom", "Crime drama", "Anime", "Reality show"],
  },
  {
    id: "ent-5",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite childhood cartoon?",
    options: ["Tom and Jerry", "Doraemon", "Shinchan", "Ben 10"],
  },
  {
    id: "ent-6",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite way to watch a movie?",
    options: ["In a theatre", "At home in bed", "With friends", "Alone with snacks"],
  },
  {
    id: "ent-7",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite time to listen to music?",
    options: ["While travelling", "Late at night", "While studying", "While getting ready"],
  },
  {
    id: "ent-8",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite superhero world?",
    options: ["Spider-Man", "Iron Man", "Batman", "Not into heroes"],
  },
  {
    id: "ent-9",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite thing to watch on YouTube?",
    options: ["Comedy videos", "Vlogs", "Gaming", "Food videos"],
  },
  {
    id: "ent-10",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite playlist mood?",
    options: ["Road trip songs", "Old throwbacks", "Late-night chill", "Gym energy"],
  },
  {
    id: "ent-11",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite ending in a movie?",
    options: ["Happy ending", "Big plot twist", "Emotional ending", "Open ending"],
  },
  {
    id: "ent-12",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite kind of reel to watch?",
    options: ["Funny memes", "Food reels", "Travel clips", "Dog & cat videos"],
  },
  {
    id: "ent-13",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite seat in a movie theatre?",
    options: ["Middle center", "Back row", "Corner seat", "Front row"],
  },
  {
    id: "ent-14",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite karaoke song type?",
    options: ["Loud Bollywood", "Sad breakup song", "English pop", "I never sing"],
  },
  {
    id: "ent-15",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite thing to rewatch?",
    options: ["Comfort sitcom", "Old Disney movie", "Funny clips", "Sports highlights"],
  },
  {
    id: "ent-16",
    category: "🎬 Movies & Music",
    prompt: "What's my favourite podcast or story type?",
    options: ["Horror stories", "Comedy chats", "Crime stories", "Life talks"],
  },

  // ── ✨ Personal Favourites (14) ────────────────────────────────────────
  {
    id: "pref-1",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite colour?",
    options: ["Black", "Blue", "Pink", "White"],
  },
  {
    id: "pref-2",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite outfit?",
    options: ["Hoodie & jeans", "Traditional wear", "Comfy pyjamas", "Oversized tee"],
  },
  {
    id: "pref-3",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite season?",
    options: ["Winter", "Rainy season", "Summer", "Spring"],
  },
  {
    id: "pref-4",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite time of the day?",
    options: ["Early morning", "Afternoon", "Sunset evening", "Late night"],
  },
  {
    id: "pref-5",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite weather?",
    options: ["Rainy and cool", "Sunny and warm", "Cold and foggy", "Breezy evening"],
  },
  {
    id: "pref-6",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite pet?",
    options: ["Dog", "Cat", "Rabbit", "No pets"],
  },
  {
    id: "pref-7",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite day of the week?",
    options: ["Friday", "Saturday", "Sunday", "Thursday"],
  },
  {
    id: "pref-8",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite place to visit?",
    options: ["Mountains", "Beach", "Big city", "Quiet village"],
  },
  {
    id: "pref-9",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite festival?",
    options: ["Diwali", "Christmas", "Holi", "New Year"],
  },
  {
    id: "pref-10",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite smell?",
    options: ["Rain on soil", "Fresh coffee", "Perfume", "Freshly baked cake"],
  },
  {
    id: "pref-11",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite emoji?",
    options: ["😂", "😭", "❤️", "✨"],
  },
  {
    id: "pref-12",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite flower?",
    options: ["Rose", "Sunflower", "Lily", "Tulip"],
  },
  {
    id: "pref-13",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite gift to get?",
    options: ["Handwritten letter", "Food or cake", "Clothes or shoes", "A surprise trip"],
  },
  {
    id: "pref-14",
    category: "✨ Personal Favourites",
    prompt: "What's my favourite footwear?",
    options: ["Sneakers", "Slides", "Boots", "Sandals"],
  },

  // ── 🛍️ Lifestyle & Fun (14) ────────────────────────────────────────────
  {
    id: "life-1",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite way to spend a weekend?",
    options: ["Sleeping in", "Going out with friends", "Watching movies", "Exploring new places"],
  },
  {
    id: "life-2",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite thing to do when I'm bored?",
    options: ["Scroll my phone", "Eat something", "Call a friend", "Take a nap"],
  },
  {
    id: "life-3",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite app?",
    options: ["Instagram", "YouTube", "WhatsApp", "Spotify"],
  },
  {
    id: "life-4",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite game?",
    options: ["Ludo", "UNO", "Video games", "Truth or Dare"],
  },
  {
    id: "life-5",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite hobby?",
    options: ["Listening to music", "Drawing or photos", "Sports", "Reading"],
  },
  {
    id: "life-6",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite way to travel?",
    options: ["Long car drive", "Train window seat", "Airplane", "Bike ride"],
  },
  {
    id: "life-7",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite thing to shop for?",
    options: ["Clothes", "Shoes", "Tech gadgets", "Snacks"],
  },
  {
    id: "life-8",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite holiday plan?",
    options: ["Trip with friends", "Family holiday", "Stay at home", "Solo getaway"],
  },
  {
    id: "life-9",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite sport to watch or play?",
    options: ["Cricket", "Football", "Badminton", "None really"],
  },
  {
    id: "life-10",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite thing to do on a rainy day?",
    options: ["Hot tea & snacks", "Sleep under a blanket", "Go out in the rain", "Watch a movie"],
  },
  {
    id: "life-11",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite way to celebrate my birthday?",
    options: ["Small party with besties", "Big dinner out", "Quiet day at home", "Short trip"],
  },
  {
    id: "life-12",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite spot in my house?",
    options: ["My bed", "Living room sofa", "Balcony or terrace", "Kitchen"],
  },
  {
    id: "life-13",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite photo style?",
    options: ["Candid laughs", "Mirror selfie", "Group photo", "Sunset back photo"],
  },
  {
    id: "life-14",
    category: "🛍️ Lifestyle & Fun",
    prompt: "What's my favourite way to relax after a long day?",
    options: ["Long shower & bed", "Music with headphones", "Talking to you", "Good food"],
  },

  // ── 💗 Friendship & Memories (24) ──────────────────────────────────────
  {
    id: "fr-1",
    category: "💗 Friendship & Memories",
    prompt: "What's my favourite memory with you?",
    options: ["Laughing till we cried", "A random outing", "Late-night chat", "A funny mistake"],
  },
  {
    id: "fr-2",
    category: "💗 Friendship & Memories",
    prompt: "What's my favourite thing about our friendship?",
    options: ["Zero fake drama", "Non-stop jokes", "Always having my back", "Feeling understood"],
  },
  {
    id: "fr-3",
    category: "💗 Friendship & Memories",
    prompt: "What's my favourite thing we do together?",
    options: ["Food hunting", "Gossiping for hours", "Sending funny reels", "Taking silly photos"],
  },
  {
    id: "fr-4",
    category: "💗 Friendship & Memories",
    prompt: "What's my favourite nickname for you (or me)?",
    options: ["Bro", "Bestie", "Idiot", "A cute inside name"],
  },
  {
    id: "fr-5",
    category: "💗 Friendship & Memories",
    prompt: "When do I need a friend the most?",
    options: ["When I'm stressed", "When I'm sad", "When I have news to share", "When I'm bored"],
  },
  {
    id: "fr-6",
    category: "💗 Friendship & Memories",
    prompt: "If I had a bad day, what would cheer me up first?",
    options: ["Good food together", "A funny meme", "Just listening to me", "A long drive"],
  },
  {
    id: "fr-7",
    category: "💗 Friendship & Memories",
    prompt: "What role do I play in our friendship?",
    options: ["The funny one", "The listener", "The planner", "The crazy one"],
  },
  {
    id: "fr-8",
    category: "💗 Friendship & Memories",
    prompt: "If I don't reply for a whole day, what do you think happened?",
    options: ["I fell asleep", "Phone battery died", "Busy with work", "Ignoring the world"],
  },
  {
    id: "fr-9",
    category: "💗 Friendship & Memories",
    prompt: "What's something that instantly makes me happy?",
    options: ["A sweet text", "Free food", "Good news", "Seeing you"],
  },
  {
    id: "fr-10",
    category: "💗 Friendship & Memories",
    prompt: "What would happen if we went on a trip together?",
    options: ["We'd get lost", "500 photos taken", "All money spent on food", "Laughing non-stop"],
  },
  {
    id: "fr-11",
    category: "💗 Friendship & Memories",
    prompt: "What makes us laugh the hardest?",
    options: ["One look at each other", "Old funny stories", "Terrible jokes", "Our own voice notes"],
  },
  {
    id: "fr-12",
    category: "💗 Friendship & Memories",
    prompt: "How do I usually show that I care?",
    options: ["Checking on you", "Sharing food", "Sending funny stuff", "Giving honest advice"],
  },
  {
    id: "fr-13",
    category: "💗 Friendship & Memories",
    prompt: "What's our best way to talk?",
    options: ["Long phone calls", "Non-stop texting", "Voice notes", "Meeting in person"],
  },
  {
    id: "fr-14",
    category: "💗 Friendship & Memories",
    prompt: "If I forgot something important, what would you do?",
    options: ["Remind me kindly", "Laugh first then help", "Fix it quietly", "Tease me forever"],
  },
  {
    id: "fr-15",
    category: "💗 Friendship & Memories",
    prompt: "What's one thing I'd never want to lose?",
    options: ["Our friendship", "My peace of mind", "My family", "My happy memories"],
  },
  {
    id: "fr-16",
    category: "💗 Friendship & Memories",
    prompt: "What would I do first if you won a big prize?",
    options: ["Demand a food treat", "Shout louder than you", "Post a proud story", "Hug you tightly"],
  },
  {
    id: "fr-17",
    category: "💗 Friendship & Memories",
    prompt: "When we meet after a long time, what happens first?",
    options: ["Big hug", "Roast each other", "Click a selfie", "Talk for 2 hours"],
  },
  {
    id: "fr-18",
    category: "💗 Friendship & Memories",
    prompt: "What's my secret love language with friends?",
    options: ["Quality time", "Funny gifts", "Kind words", "Helping out"],
  },
  {
    id: "fr-19",
    category: "💗 Friendship & Memories",
    prompt: "Which kind of text from you makes me smile?",
    options: ["'Reached home?'", "'Guess what happened'", "'Thinking of you'", "'Food?'"],
  },
  {
    id: "fr-20",
    category: "💗 Friendship & Memories",
    prompt: "What's something I never say out loud but feel?",
    options: ["I miss you", "I'm proud of you", "I need a hug", "Thank you for staying"],
  },
  {
    id: "fr-21",
    category: "💗 Friendship & Memories",
    prompt: "What's our friendship's strongest point?",
    options: ["Trust", "Honesty", "Endless laughs", "Always forgiving"],
  },
  {
    id: "fr-22",
    category: "💗 Friendship & Memories",
    prompt: "What would make our next hangout perfect?",
    options: ["Great street food", "Music & a drive", "No phones", "Just talking"],
  },
  {
    id: "fr-23",
    category: "💗 Friendship & Memories",
    prompt: "Which promise do I always keep?",
    options: ["Keeping secrets", "Being there in trouble", "Sharing snacks", "Giving real advice"],
  },
  {
    id: "fr-24",
    category: "💗 Friendship & Memories",
    prompt: "What will we still be doing 10 years from now?",
    options: ["Laughing at old jokes", "Planning trips", "Roasting each other", "All of these!"],
  },

  // ── 😂 Funny & Crazy (18) ──────────────────────────────────────────────
  {
    id: "fun-1",
    category: "😂 Funny & Crazy",
    prompt: "What's the first thing I'd do after getting ₹10 lakh?",
    options: ["Buy food & treats", "Book a big trip", "Clear my shopping cart", "Hide it silently"],
  },
  {
    id: "fun-2",
    category: "😂 Funny & Crazy",
    prompt: "If I suddenly got famous, what would be the funny reason?",
    options: ["A silly meme", "Doing something crazy", "My dramatic face", "A viral joke"],
  },
  {
    id: "fun-3",
    category: "😂 Funny & Crazy",
    prompt: "If I got caught by the police, what funny thing did I do?",
    options: ["Talking back", "Speeding for food", "Blaming my friend", "Being too loud"],
  },
  {
    id: "fun-4",
    category: "😂 Funny & Crazy",
    prompt: "What's my most common excuse to cancel plans?",
    options: ["'I have a headache'", "'Feeling too sleepy'", "'Parents said no'", "'Too much work'"],
  },
  {
    id: "fun-5",
    category: "😂 Funny & Crazy",
    prompt: "If we switched phones for 24 hours, who panics first?",
    options: ["Me, 100%", "You, 100%", "Both of us", "Neither — we're clean"],
  },
  {
    id: "fun-6",
    category: "😂 Funny & Crazy",
    prompt: "We're stuck on an island. What do I do first?",
    options: ["Look for food", "Cry dramatically", "Take a nap", "Boss everyone around"],
  },
  {
    id: "fun-7",
    category: "😂 Funny & Crazy",
    prompt: "What's something I do confidently even though I'm bad at it?",
    options: ["Singing", "Dancing", "Cooking", "Giving directions"],
  },
  {
    id: "fun-8",
    category: "😂 Funny & Crazy",
    prompt: "When I say 'I'm 5 minutes away', what's the truth?",
    options: ["Actually near", "Just leaving home", "Still getting ready", "Still in bed"],
  },
  {
    id: "fun-9",
    category: "😂 Funny & Crazy",
    prompt: "What silly thing would I buy if I became rich tomorrow?",
    options: ["100 pairs of shoes", "A private food chef", "A giant soft toy", "Every gadget I see"],
  },
  {
    id: "fun-10",
    category: "😂 Funny & Crazy",
    prompt: "What's my funniest habit during a movie?",
    options: ["Falling asleep", "Talking the whole time", "Eating all snacks fast", "Guessing the ending"],
  },
  {
    id: "fun-11",
    category: "😂 Funny & Crazy",
    prompt: "How long would I survive in a zombie attack?",
    options: ["10 minutes", "One day", "One month", "I'd be the boss"],
  },
  {
    id: "fun-12",
    category: "😂 Funny & Crazy",
    prompt: "What do I say right after making a bad choice?",
    options: ["'YOLO!'", "'It's fine, chill'", "'Never again!'", "'Totally worth it'"],
  },
  {
    id: "fun-13",
    category: "😂 Funny & Crazy",
    prompt: "What happens when I see a cute dog or cat?",
    options: ["Baby-talk right away", "Click 10 photos", "Smile and walk past", "Try to take it home"],
  },
  {
    id: "fun-14",
    category: "😂 Funny & Crazy",
    prompt: "Which funny award would I win in our group?",
    options: ["Always Late", "Drama King/Queen", "Food Monster", "Sleep Champion"],
  },
  {
    id: "fun-15",
    category: "😂 Funny & Crazy",
    prompt: "What's my funniest midnight idea?",
    options: ["'Let's start a business'", "'I'll wake up at 5 AM'", "'Let's order food'", "'Let's cut my hair'"],
  },
  {
    id: "fun-16",
    category: "😂 Funny & Crazy",
    prompt: "If my life was a movie, what would it be?",
    options: ["A comedy mess", "A chill drama", "A food show", "A crazy adventure"],
  },
  {
    id: "fun-17",
    category: "😂 Funny & Crazy",
    prompt: "What's my reaction when I trip in public?",
    options: ["Pretend to jog", "Look at the floor", "Laugh so loud", "Run away fast"],
  },
  {
    id: "fun-18",
    category: "😂 Funny & Crazy",
    prompt: "What do I lose the most often?",
    options: ["My phone", "My keys", "My sunglasses", "My focus"],
  },

  // ── 🧠 Personality & Habits (18) ───────────────────────────────────────
  {
    id: "per-1",
    category: "🧠 Personality & Habits",
    prompt: "What's my biggest red flag?",
    options: ["Overthinking", "Replying late", "Being stubborn", "Saying 'I'm fine'"],
  },
  {
    id: "per-2",
    category: "🧠 Personality & Habits",
    prompt: "Which habit of mine can be annoying?",
    options: ["Checking my phone", "Changing plans", "Being late", "Repeating stories"],
  },
  {
    id: "per-3",
    category: "🧠 Personality & Habits",
    prompt: "How many alarms do I need to wake up?",
    options: ["Just 1", "3 to 5 alarms", "10+ alarms", "Someone calls me"],
  },
  {
    id: "per-4",
    category: "🧠 Personality & Habits",
    prompt: "What's my texting style?",
    options: ["Fast replies", "8 short texts", "Long voice notes", "Reply in my head"],
  },
  {
    id: "per-5",
    category: "🧠 Personality & Habits",
    prompt: "What do I do when someone makes me angry?",
    options: ["Go completely quiet", "Say it right away", "Fake a smile", "Complain to you"],
  },
  {
    id: "per-6",
    category: "🧠 Personality & Habits",
    prompt: "What's always inside my bag or pocket?",
    options: ["Earbuds", "Snacks", "Lip balm", "A charger"],
  },
  {
    id: "per-7",
    category: "🧠 Personality & Habits",
    prompt: "How do I react when plans get cancelled?",
    options: ["Secretly happy", "A little sad", "Make a new plan", "Go straight to sleep"],
  },
  {
    id: "per-8",
    category: "🧠 Personality & Habits",
    prompt: "What do I do first when food arrives?",
    options: ["Take a photo", "Start eating fast", "Share with others", "Ask for extra sauce"],
  },
  {
    id: "per-9",
    category: "🧠 Personality & Habits",
    prompt: "What's my biggest weakness?",
    options: ["Too emotional", "Too lazy", "Trusting too fast", "Can't say no"],
  },
  {
    id: "per-10",
    category: "🧠 Personality & Habits",
    prompt: "How do I finish a big task?",
    options: ["Start days early", "Slow and steady", "Last-minute rush", "Forget and panic"],
  },
  {
    id: "per-11",
    category: "🧠 Personality & Habits",
    prompt: "Am I more of an introvert or extrovert?",
    options: ["Full introvert", "Full extrovert", "Mix of both", "Shy until comfortable"],
  },
  {
    id: "per-12",
    category: "🧠 Personality & Habits",
    prompt: "What annoys me the fastest?",
    options: ["Dry replies", "Rude people", "Loud chewing", "Fake friends"],
  },
  {
    id: "per-13",
    category: "🧠 Personality & Habits",
    prompt: "What makes me shy the quickest?",
    options: ["Sweet compliments", "Everyone staring", "Public speaking", "Meeting new people"],
  },
  {
    id: "per-14",
    category: "🧠 Personality & Habits",
    prompt: "What's my morning mood?",
    options: ["Super happy", "Don't talk to me", "Half asleep", "Need tea/coffee first"],
  },
  {
    id: "per-15",
    category: "🧠 Personality & Habits",
    prompt: "How do I spend money?",
    options: ["Big saver", "Spends on food", "Online shopper", "Spends on friends"],
  },
  {
    id: "per-16",
    category: "🧠 Personality & Habits",
    prompt: "What's my most-used line?",
    options: ["'Bro, seriously?'", "'Wait a minute'", "'I'm so hungry'", "'Leave it, yaar'"],
  },
  {
    id: "per-17",
    category: "🧠 Personality & Habits",
    prompt: "What do I do when I'm stressed?",
    options: ["Eat comfort food", "Sleep it off", "Talk to someone", "Stay alone quietly"],
  },
  {
    id: "per-18",
    category: "🧠 Personality & Habits",
    prompt: "What's my best personality trait?",
    options: ["Kind heart", "Funny sense of humour", "Very loyal", "Always calm"],
  },
] as const;

const FAVOURITE_CATEGORIES: readonly BestieQuestionCategory[] = [
  "🍕 Food & Drinks",
  "🎬 Movies & Music",
  "✨ Personal Favourites",
  "🛍️ Lifestyle & Fun",
];

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSurpriseBucketTargets(count: 5 | 10 | 15): {
  favourites: number;
  friendship: number;
  funny: number;
  personality: number;
} {
  // Exact 50% favourites / 20% friendship / 15% funny / 15% personality mix
  if (count === 5) {
    return { favourites: 2, friendship: 1, funny: 1, personality: 1 };
  }
  if (count === 10) {
    return { favourites: 5, friendship: 2, funny: 2, personality: 1 };
  }
  return { favourites: 8, friendship: 3, funny: 2, personality: 2 };
}

export function generateBestieQuestions(options: {
  count: 5 | 10 | 15;
  categories: BestieQuestionCategory[] | "surprise";
  excludePrompts?: string[];
}): BestieQuizQuestion[] {
  const excluded = new Set(
    (options.excludePrompts ?? []).map((p) => p.trim().toLowerCase())
  );
  const usedPrompts = new Set<string>(excluded);
  const picked: BestieBankQuestion[] = [];

  const takeFromPool = (pool: BestieBankQuestion[], target: number) => {
    let taken = 0;
    for (const q of shuffleArray(pool)) {
      if (taken >= target || picked.length >= options.count) break;
      const key = q.prompt.trim().toLowerCase();
      if (!usedPrompts.has(key)) {
        usedPrompts.add(key);
        picked.push(q);
        taken++;
      }
    }
  };

  if (options.categories === "surprise" || options.categories.length === 0) {
    const targets = getSurpriseBucketTargets(options.count);
    takeFromPool(
      BESTIE_GENZ_QUESTION_BANK.filter((q) =>
        FAVOURITE_CATEGORIES.includes(q.category)
      ),
      targets.favourites
    );
    takeFromPool(
      BESTIE_GENZ_QUESTION_BANK.filter(
        (q) => q.category === "💗 Friendship & Memories"
      ),
      targets.friendship
    );
    takeFromPool(
      BESTIE_GENZ_QUESTION_BANK.filter(
        (q) => q.category === "😂 Funny & Crazy"
      ),
      targets.funny
    );
    takeFromPool(
      BESTIE_GENZ_QUESTION_BANK.filter(
        (q) => q.category === "🧠 Personality & Habits"
      ),
      targets.personality
    );
  } else {
    const selectedCategories = options.categories;
    const byCategory = new Map<BestieQuestionCategory, BestieBankQuestion[]>();
    for (const cat of selectedCategories) {
      byCategory.set(
        cat,
        shuffleArray(
          BESTIE_GENZ_QUESTION_BANK.filter(
            (q) =>
              q.category === cat &&
              !usedPrompts.has(q.prompt.trim().toLowerCase())
          )
        )
      );
    }

    let progress = true;
    while (picked.length < options.count && progress) {
      progress = false;
      for (const cat of shuffleArray(selectedCategories)) {
        if (picked.length >= options.count) break;
        const list = byCategory.get(cat) ?? [];
        while (list.length > 0) {
          const next = list.pop()!;
          const key = next.prompt.trim().toLowerCase();
          if (!usedPrompts.has(key)) {
            usedPrompts.add(key);
            picked.push(next);
            progress = true;
            break;
          }
        }
      }
    }
  }

  // Fallback fill if narrow category or excludePrompts left fewer than `count`
  if (picked.length < options.count) {
    takeFromPool([...BESTIE_GENZ_QUESTION_BANK], options.count - picked.length);
  }

  // If even excluding previous prompts ran short, allow fresh picks from bank avoiding duplicates inside this quiz
  if (picked.length < options.count) {
    const inQuiz = new Set(picked.map((q) => q.prompt.trim().toLowerCase()));
    for (const q of shuffleArray(BESTIE_GENZ_QUESTION_BANK)) {
      if (picked.length >= options.count) break;
      const key = q.prompt.trim().toLowerCase();
      if (!inQuiz.has(key)) {
        inQuiz.add(key);
        picked.push(q);
      }
    }
  }

  return shuffleArray(picked).map((q) => ({
    prompt: q.prompt,
    options: [...q.options] as [string, string, string, string],
    correctIndex: 0,
  }));
}

export function replaceSingleBestieQuestion(
  currentQuestions: BestieQuizQuestion[],
  targetIndex: number,
  categories: BestieQuestionCategory[] | "surprise"
): BestieQuizQuestion | null {
  const existingPrompts = currentQuestions
    .map((q) => q.prompt.trim().toLowerCase())
    .filter(Boolean);
  const currentPrompt = currentQuestions[targetIndex]?.prompt
    .trim()
    .toLowerCase();

  const chosenCategories =
    categories === "surprise" || categories.length === 0
      ? [...BESTIE_QUESTION_CATEGORIES]
      : categories;

  const preferredCandidates = shuffleArray(
    BESTIE_GENZ_QUESTION_BANK.filter(
      (q) =>
        chosenCategories.includes(q.category) &&
        !existingPrompts.includes(q.prompt.trim().toLowerCase())
    )
  );

  const fallbackCandidates = shuffleArray(
    BESTIE_GENZ_QUESTION_BANK.filter(
      (q) =>
        !existingPrompts.includes(q.prompt.trim().toLowerCase()) &&
        q.prompt.trim().toLowerCase() !== currentPrompt
    )
  );

  const replacement = preferredCandidates[0] ?? fallbackCandidates[0];
  if (!replacement) {
    return null;
  }

  return {
    prompt: replacement.prompt,
    options: [...replacement.options] as [string, string, string, string],
    correctIndex: 0,
  };
}

export function getBestieQuestionCategory(prompt: string): BestieQuestionCategory | null {
  const normalized = prompt.trim().toLowerCase();
  const match = BESTIE_GENZ_QUESTION_BANK.find(
    (q) => q.prompt.trim().toLowerCase() === normalized
  );
  return match?.category ?? null;
}

export function getBestiePickReaction(optionIndex: number): string {
  const lines = [
    "Locked in! Hope you know your bestie! 😉",
    "Ooo bold pick! Let's see if you're right! 🔥",
    "Interesting choice... trusting your gut! ✨",
    "Classic bestie guess! Keep going! 💗",
  ];
  return lines[Math.abs(optionIndex) % lines.length];
}

export function getBestieScoreReaction(score: number, total: number): {
  percentage: number;
  reaction: string;
} {
  const percentage =
    total > 0 ? Math.max(0, Math.min(100, Math.round((score / total) * 100))) : 0;

  if (percentage >= 90) {
    return {
      percentage,
      reaction: "WOW! You know me way too well! Bestie forever! 💗",
    };
  }
  if (percentage >= 70) {
    return {
      percentage,
      reaction: "Nice one! You really know your bestie! 🔥",
    };
  }
  if (percentage >= 40) {
    return {
      percentage,
      reaction: "Not bad! Time to hang out more and catch up! 😂",
    };
  }
  return {
    percentage,
    reaction: "Haha, do we even know each other?! 💀",
  };
}
