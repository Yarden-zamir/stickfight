// Everything the mice shout. Each topic has a weight (1 is always worth saying) and a pool of lines.
// A line with a | is a short exchange: the second half comes from another mouse. Keep every half under 40 letters.
// They react to what just happened, so nothing here may give away a beat that has not been seen yet.

/** Lines about the arena itself, for quiet moments. One list per arena, in the order of SCENES. */
const PLACE = [
  [
    'My hole has the best view!',
    'Who lives in the hole above me?',
    'It echoes in here! Here! Here!',
    'Nobody lean on the wall, please.',
    'I was born in this wall.',
    'Is that lantern safe?|Define safe.',
  ],
  [
    'Do not look down.',
    'I can see my house from here!',
    'The rent up here is criminal.',
    'Neighbours! Keep it down!|No!',
    'Who parked on the roof?',
    'Best rooftop in town!',
  ],
  [
    'Shoes off at the door!',
    'This cushion is heavenly.',
    'So peaceful. Now HIT something!',
    'Breathe in... breathe out... PUNCH!',
    'I came here to meditate.',
    'My foot fell asleep.|Mine too.',
  ],
  [
    'Nobody look behind you.',
    'Is something breathing on us?',
    'It is just a cat.|JUST?',
    'I am sitting on chapter three.',
    'Good kitty. Goooood kitty.',
    'Why is it so quiet back there?',
    'I have not finished this book!',
  ],
  [
    'In space, everyone can hear you boo.',
    'My helmet is fogging up.',
    'Who is steering this rock?',
    'I can see the whole world!',
    'One small step for a mouse...',
    'I dropped my snack. It floated off.',
  ],
  [
    'My seat is getting warm.',
    'Is lava bad for fur?|Very.',
    'Do NOT drop anything.',
    'Free sauna!',
    'Who picked this place?',
    'I should have sat in the back.',
    'Is the floor supposed to glow?',
  ],
]
/** Lines about what is passing by behind the fight: one list per event of every arena. */
const PASSING = [
  [
    ['Loose wheel! LOOSE WHEEL!', 'There it goes again.', 'Somebody catch that!'],
    ['Is that Kevin?!|KEVIN, GET DOWN!', 'Show-off!', 'He does this every night.'],
    ['Nobody move. Spider.', 'Hello, eight-legs!', 'It just wants to watch.'],
  ],
  [
    ['Ooh, a blimp!', 'We are on the blimp!|Where? WHERE?', 'Who can afford a blimp?'],
    ['Ooooh!|Aaaaah!', 'Fireworks! For US?', 'So pretty. Oh right, the fight.'],
    ['Pigeons. Ugh.', 'Rush hour.', 'Do they have tickets?'],
  ],
  [
    ['Look, cranes!', 'That means good luck.', 'So graceful. Unlike this fight.'],
    ['Did that fish just JUMP?', 'Go, fish, go!', 'That carp trains harder than me.'],
    ['DRAGON!|It is paper.', 'I helped paint that!', 'Prettiest dragon ever!'],
  ],
  [
    ['The yarn! It wants the yarn!', 'Keep bouncing, keep bouncing...', 'Nobody touch the yarn.'],
    ['Shhh. It is asleep.', 'Do not wake it. DO NOT WAKE IT.', 'Aww, it snores!'],
    ['PAW! PAW! PAW!', 'Duck!', 'It is feeling around for us!'],
  ],
  [
    ['Shooting star!|I wished for a KO.', 'Make a wish!', 'Pew! Pew! Pew!'],
    ['We have liftoff!', 'Was that our ride home?', 'Bye, rocket!'],
    ['Wheeee!', 'That looks fun. Can I try?', 'Come back down, Linda!'],
  ],
  [
    ['She is blowing!', 'That is normal, right?|RIGHT?', 'Umbrellas up!'],
    ['Is that a WHALE?!', 'It lives in LAVA?!', 'Big fella! Hello!'],
    ['Whoa, hot hot hot!', 'My eyebrows!', 'Nice fountain.'],
  ],
]

/** More for every topic. {N} is the fighter it is about, {O} the other one. */
const MORE = {
  start: [
    'I sharpened my squeak for this!',
    'Everybody do the wave!|We are eleven mice.',
    'Rules? What rules?',
    'May the best stick win!',
    'I bet my left whisker!',
    'First row, baby!',
    'Shoelaces tied? You have no shoes.',
    'I have a good feeling. Or gas.',
    'They look bigger on the poster.',
    'Is it too late to change my bet?',
    'Ding ding! ...was that me?',
    'Fight fair! Or funny!',
    'Mum said I could stay up!',
    'Who do I sue if I get hit?',
  ],
  again: [
    '{N} did NOT like that last one!',
    '{N} watched the replay. Twice.',
    'Second wind for {N}!',
    '{N} has that look now.',
    'Forget the last one, {N}!',
  ],
  ahead: ['{N} is feeling fancy!', 'Pressure is on {O} now!', '{N} brought a trophy shelf.', 'Do not get cocky, {N}!'],
  'after draw': ['Draws are for paper!', 'I want a WINNER!'],
  'one-sided': [
    '{N} needs a new plan. Any plan.',
    'It is only a flesh wound, {N}!',
    'I bet on {N}. I am a fool.',
    'Statistically, {N} is due!',
  ],
  'last round': [
    'Nobody blink for a minute!',
    'My lucky sock is ON!',
    'I cancelled my whole evening!',
    'Tell my wife I love her!|You are at a fight, Gary.',
  ],
  even: ['Flip a coin, honestly!', 'My nerves are string!'],
  place: ['Whose tail is this?', 'Best seats in the house. I think.'],
  points: [
    'We came for a KO and got MATHS!',
    'Is that a win or a tie-breaker nap?',
    'Shake hands. Now punch them.',
    'Refund! Half a refund!',
  ],
  double: ['Synchronised falling! Ten points!', 'Who won?|The floor.', 'They cancelled each other out!'],
  ko: [
    'Somebody turn them off and on again!',
    'That mouse is now a rug!',
    'And that, kids, is physics!',
    'BOOM! Lights, camera, NAP!',
    'They are counting sheep now!',
    'Put that on a T-shirt!',
    'I spilled everything I own!',
    'Call their mum!',
    'Down like my phone battery!',
    '{N} pressed the off button!',
    'Folded like a deckchair!',
    'My ears are still ringing!',
    'Do they do refunds on teeth?',
    'Best. Tuesday. EVER.',
    'I need to sit down.|You ARE sitting.',
  ],
  easy: ['Did {N} even wake up?', '{N} did that before breakfast!', 'Like taking crumbs from a pigeon!'],
  narrow: ['I chewed through my seat!', 'Held together by hope and tape!', 'One sneeze would have done it!'],
  fast: ['I was still finding my seat!', 'I went for a drink! ONE drink!', 'Is there a second show?'],
  comeback: [
    'Write a song about this!',
    'Back from the DEAD!',
    'I tore up my bet too early!',
    'Never leave early, kids!',
  ],
  thrown: [
    'Delivery for {N}!',
    'Extra topping for {N}!',
    'I aimed for the other one. Oops.',
    'My physio said not to throw.',
    'Ten points for the hair!',
    'You are welcome, {N}!',
    'That one had my name on it. Still does.',
    'Now you are a sandwich.',
    'Does that count as catering?',
    'Who threw a SHOE?',
    'And I have plenty more!',
    'My mum can throw harder!|I AM your mum.',
  ],
  warning: [
    'I have an arm and I will use it!',
    '{N}, blink twice if you are alive.',
    'Do not test a hungry mouse.',
    'Somebody hold my drink.',
    'I did my stretches. I am ready.',
    'This is your final boarding call!',
    '{N}, I will count to ONE.',
    'It is not a threat. It is a menu.',
    'Any last moves?',
    'Aim for the head!|Which head?',
    'On my signal...',
  ],
  bored: [
    'I just watched my fur grow.',
    'Is this the loading screen?',
    'I came for a fight, not a stroll!',
    'My plant is more exciting.',
    'Someone poke {N} with a stick.',
    'Did they sign a peace treaty?',
    'I counted the ceiling. All of it.',
    'Is this slow motion?|No. Sadly.',
    'Even the wall is yawning.',
    'Shall we play cards?',
    'I have read shorter silences.',
    '{N} is loading... 3 percent.',
    'Paint dries with more passion!',
    'My knee moves more than that!',
    'Punch! It is in the job title!',
    'I have seen statues with more drive.',
  ],
  limit: [
    'Who shook the bottle?',
    '{N} just found second gear!',
    'That is not a haircut. That is a WARNING.',
    'Get behind something!',
    '{N} skipped angry and went to GOLD!',
    'Is that legal indoors?',
    'I need sunglasses for that mood!',
  ],
  'nearly out': [
    '{N} is running on fumes!',
    '{N} is one sneeze from bed!',
    'Is there a chair for {N}?',
    'Knees! Hold those knees!',
    '{N} sees birds. And their cousins.',
    'Quick, somebody say something nice!',
    'My mum could finish this!',
    'Hang on by the toenails, {N}!',
  ],
  beaten: [
    '{N} is winning at LOSING!',
    '{N} should try the other plan.',
    'Has {N} considered hitting back?',
    'I am sending {N} a card.',
    '{O} is playing a different game!',
  ],
  wall: [
    'Hello, wall!|Hello!',
    'The wall did not see it coming!',
    'New wallpaper!',
    'Free stamp on the wall!',
    'Insurance! INSURANCE!',
  ],
  'first blood': [
    'Somebody woke up!',
    'There goes the friendship!',
    'That is a hello!',
    'The ice is broken. And a rib.',
  ],
  streak: [
    'Combo! COMBO!',
    '{O} should read the manual!',
    'Buy two, get one free!',
    'That is not a streak, that is a hobby!',
  ],
  'long streak': [
    'Is {O} a drum?',
    'Leave some for the rest of us!',
    '{N} forgot where the brakes are!',
    'This is a massage at this point!',
  ],
  monster: [
    'I think I saw their ancestors!',
    'My seat moved. I moved. We ALL moved.',
    'That punch has its own postcode!',
    'Delete that! DELETE THAT!',
    '{O} just forgot their own name!',
    'That was heard in SPACE!',
  ],
  'big hit': [
    'That is coming out of the deposit!',
    'My ancestors flinched!',
    'That will buff right out!',
    'Right in the feelings!',
    'I just swallowed my gum!',
    'Ouch, said everyone!',
    'That sounded expensive!',
    'There goes the weekend!',
    'I felt that in my mortgage!',
    'Someone check the tail!',
    '{O} will remember that one!|{O} will NOT.',
    'That is gonna be purple.',
    'My eyebrows moved!',
    'Ow ow ow. Do another one.',
  ],
  'hit uppercut': [
    'Say hi to the birds!',
    'Elevator! Top floor!',
    'That chin had it coming!',
    'And the crowd goes... up!',
    'Bring back a souvenir!',
    'Houston, we have a rat!',
  ],
  'hit sweep': [
    'Timbeeer... oh wait, just legs.',
    'Banana! Who dropped a banana?',
    'Knees are optional now!',
    'The floor sends its love!',
    'Tripped by the best!',
  ],
  'hit grab': [
    'Return this item to sender!',
    'Not on the good carpet!',
    'Luggage handling at its finest!',
    'That is one way to say hello!',
    'Recycling day!',
  ],
  'hit fondue': [
    'That is a tan for life!',
    'Did anyone bring sunscreen?',
    'I can smell my whiskers!',
    'Medium rare!',
    'Turn it DOWN!',
    'So THAT is where the power went!',
  ],
  'hit jab': [
    'Knock knock knock knock KNOCK!',
    'Is that morse code?',
    'Popcorn! It sounds like popcorn!',
    'One for every birthday!',
    'Somebody unplug those hands!',
    'That is a very rude piano!',
  ],
  'hit jump_kick': [
    'Incoming! INCOMING!',
    'Those are size nine!',
    'Now boarding: your FACE!',
    'Did they just fly economy?',
    'Gravity did most of that!',
  ],
  'hit kick': [
    'Goal! GOOOAL!',
    'Boot size: painful!',
    'Straight in the snack drawer!',
    'That leg has a licence!',
    'Stretch first, kids!',
  ],
  'hit cheese_throw': [
    'Food fight!',
    'Same day delivery!',
    'Return postage not included!',
    'That is a waste of groceries!',
  ],
  'hit scrap': [
    'Eyes closed, heart open!',
    'That was an accident. A GOOD one.',
    'Style points: zero. Pain: ten.',
    'Even {N} looks surprised!',
    'Taught by raccoons!',
    'Works every time, sometimes!',
  ],
  flank: ['Rear window service!', 'Check your mirrors, {O}!', 'Tap tap. Who is there? POW!'],
  dive: ['Is it a bird? Is it OUCH?', 'Free fall, paid landing!', 'The sky is attacking!'],
  'guard broken': ['Shield? Denied!', 'Lifted like a wet cat!', 'So much for hiding!'],
  tickle: ['I hit harder when I wave!', 'Cute.', 'Was that a love tap?', 'My sneeze did more damage!'],
  'caught charging': ['Update cancelled!', 'Please do not unplug while loading!', '{O} was mid-sparkle!'],
  trade: [
    'A very honest conversation!',
    'Even split! Of pain!',
    'You hang up. No, YOU hang up!',
    'They both chose violence!',
  ],
  'both miss': [
    'A masterclass in nothing!',
    'The air wants a rematch!',
    'Somewhere, a coach is crying.',
    'Beautiful choreography! Zero contact!',
  ],
  'beam miss': ['You had ONE beam!', 'New window, anyone?', "That was somebody's house!", 'Bold. Bright. Wrong.'],
  'miss again': [
    '{N} is swatting flies!',
    'I could draw {N} a map!',
    'Warmer... warmer... no.',
    'Aim is a mindset, apparently!',
    '{N} fights like I park!',
  ],
  miss: [
    'The breeze was lovely, thanks!',
    'And the invisible mouse goes down!',
    'Practice swing! Surely!',
    'I have done that. In a dream.',
    'Refund on that punch!',
    'Points for enthusiasm!',
    'Try hitting the one with the face!',
    'Air: one. {N}: zero.',
    'Mind the gap!',
  ],
  stuffed: [
    'Denied! Next!',
    'You were saying, {N}?',
    'Request rejected!',
    'Sorry, we are closed!',
    'Your punch is in another queue!',
  ],
  parry: [
    'Not today! Not TOMORROW!',
    'Address unknown!',
    'Have it back, it is ugly!',
    'That was a trap! I LOVE traps!',
    'Politely declined!',
    'I practise that in the shower!',
  ],
  dodge: [
    'Did {O} leave already?',
    'Blink and you miss. Literally!',
    'Now that is personal space!',
    'Hide and seek champion!',
  ],
  slip: ['Excuse me, coming through!', 'Slicker than my uncle!', 'One step, zero problems!'],
  block: ['Computer says no!', 'Built like a fridge!', 'Come back with a warrant!', 'The door is LOCKED!'],
  snack: [
    'Who brings lunch to a fight?',
    'Crunchy!|I can hear it from here!',
    'Healthy choice!',
    'I skipped lunch for THIS?',
  ],
  'snack lost': ['A minute of silence, please.', 'It was so young...', 'That sandwich had a family!'],
  down: [
    'Is {N} inspecting the floor?',
    'Press any key to continue!',
    'Tuck them in, somebody!',
    'Snooze button! SNOOZE!',
    '{N} found a coin down there!',
  ],
  'same move': ['Copy. Paste. Copy. Paste.', 'I smell a favourite!', '{N} only read page one!', 'Is this a rerun?'],
  'same move forever': ['It is a lifestyle now!', 'Scratch the record! SCRATCH IT!', 'My clock has more ideas!'],
  fly: ['Excuse me, that is a STICKMAN!', 'Mind the lamps!', 'No refunds on gravity!', 'Show-off with a view!'],
  charge: [
    'My phone charges faster!',
    'Smells like a thunderstorm!',
    'Do not touch it. Do NOT lick it.',
    'That is a lot of drama for one mouse!',
  ],
  power: ['Are those numbers REAL?', 'I felt that in my fillings!', 'Unplug {N}! Slowly!'],
  tired: [
    '{N} should have stretched!',
    'That is my face on stairs!',
    '{N} needs a tiny bench!',
    'Has {N} tried breathing?',
  ],
  'knife edge': [
    'I have stopped breathing for them!',
    'This is worse than exams!',
    'If I faint, film it!',
    'Sudden death! Emotionally!',
    'My heart does not have insurance!',
  ],
  close: ['Somebody call it! Not me!', 'Closer than my cousins!', 'Neck and neck! Do they HAVE necks?'],
  far: ['Shout if you want to fight!', 'Is this a long-distance thing?', 'Send a letter!', 'Bring binoculars!'],
  nose: ['Do they need a minute alone?', 'Mint? Anyone? They need a mint.', 'Say something! Anything!'],
  meltdown: ['Hold on to your tails!', 'This is where legends happen!', 'I paid for THIS part!', 'Turn the heat UP!'],
  overtime: [
    'I packed a toothbrush for this!',
    'My parking just ran out!',
    'We live here now.',
    'Extra fight! Extra FIGHT!',
  ],
  'small talk': [
    'I am not crying. You are crying.',
    'My therapist will hear about this.',
    'Do I smell popcorn?|You smell.',
    'I could take them.|Which one?',
    'What is their skincare routine?',
    'I have been holding it since round one.',
    'Who won last year?|There was a last year?',
    'My uncle invented punching.',
    'Is it rude to leave?|Very.',
    'I only came for the parking.',
    'I blinked and grew a grey hair.',
    'I drew a picture of you.|That is a potato.',
    'Do sticks have bones?|Do NOT ask that.',
    'I named my kid after a kick.',
    'Quiet now. They can smell gossip.',
    'My other seat is a throne.',
    'Is this on the exam?',
    'I have notes. So many notes.',
    'We should do this every week!|We do.',
    'What is the wifi here?',
    'I bet they are friends really.',
    'My foot is asleep. Lucky foot.',
    'Trade seats?|Never.',
    'Do you think they like us?|No.',
    'I miss my couch.',
  ],
}

/** What was said to be true of a fighter so far in this round. */
function history(r, i, s, o) {
  const past = r.beats.slice(0, i + 1)
  const row = f => {
    let k = 0
    for (let j = i; j >= 0 && f(past[j][s], past[j][o]); j--) k++
    return k
  }
  return {
    hits: past.filter(b => b[s].result === 'hit').length,
    dealt: past.reduce((a, b) => a + (b[s].dmg || 0), 0),
    streak: row(e => e.result === 'hit'),
    misses: row(e => e.result === 'whiff'),
    same: row((e, v) => e.move === past[i][s].move),
    lowest: Math.min(...past.map(b => b[s].hp)),
  }
}

/** All topics that fit after beat i, as { w, side, key, lines }. The caller picks one topic and a line nobody has heard yet. */
export function remarks({ rounds, ri, i, n, move, mood, scene, passing }) {
  const r = rounds[ri]
  const out = []
  const who = { N: n.a, O: n.b }
  const about = s => {
    who.N = n[s]
    who.O = n[s === 'a' ? 'b' : 'a']
  }
  const say = (key, w, side, ...lines) => {
    if (side && /^(again|ahead|one-sided|easy|narrow|comeback|ko)$/.test(key)) about(side)
    out.push({
      key,
      w,
      side,
      lines: [...lines.flat(), ...(MORE[key] || []).map(l => l.replace(/\{N\}/g, who.N).replace(/\{O\}/g, who.O))],
    })
  }
  const before = rounds.slice(0, ri)
  const wins = { a: before.filter(q => q.winner === 'a').length, b: before.filter(q => q.winner === 'b').length }
  if (i < 0) {
    say(
      'start',
      0.8,
      null,
      'Ooh, it starts!',
      "I'm just here for the snacks.",
      'Down in front!',
      'Shhh! They woke up!',
      'Is this seat taken?',
      'Did I miss anything?|Not yet!',
      'I call the winner!',
      'Quiet! Quiet! Okay, LOUD!',
      'Hold my tail, it starts!',
      `My money is on ${n.a}!`,
      `${n.b} looks ready!`,
      `${n.a}! ${n.a}! ${n.a}!`,
      `I made a banner for ${n.b}!|It says "HI MUM".`,
      'Who are we cheering for?|Yes!',
    )
    const last = before.at(-1)
    if (last?.winner) {
      const W = last.winner
      const L = W === 'a' ? 'b' : 'a'
      say(
        'again',
        0.7,
        L,
        `${n[L]} wants revenge!`,
        `New round, new ${n[L]}!`,
        `Shake it off, ${n[L]}!`,
        `${n[L]} has a plan. I hope.`,
      )
      say('ahead', 0.6, W, `${n[W]} took the last one!`, `Same again, ${n[W]}!`, `Is ${n[W]} even sweating?`)
    }
    if (last && !last.winner) say('after draw', 0.8, null, 'No draw this time, please!', 'Somebody WIN this one!')
    if (ri > 1 && wins.a !== wins.b) {
      const W = wins.a > wins.b ? 'a' : 'b'
      const L = W === 'a' ? 'b' : 'a'
      if (wins[W] - wins[L] > 1)
        say(
          'one-sided',
          0.7,
          L,
          `Come ON, ${n[L]}!`,
          `I still believe in ${n[L]}!|You do?`,
          `${n[L]} is saving it for the end.`,
        )
    }
    if (ri === 5)
      say(
        'last round',
        0.95,
        null,
        'LAST ROUND!',
        'This is it. This is IT!',
        "I can't feel my whiskers!",
        'Everything on this one!',
      )
    if (ri > 2 && wins.a === wins.b) say('even', 0.75, null, 'All square! I love it!', 'Even! My heart!')
    say('place', 0.5, null, PLACE[scene])
    return out
  }
  const b = r.beats[i]
  if (!b) return out
  const end = i === r.beats.length - 1
  const gap = Math.abs(b.a.x - b.b.x)
  const quietBeat = !b.a.dmg && !b.b.dmg
  if (end) {
    if (!r.ko) {
      say(
        'points',
        1,
        null,
        "That's it?!",
        'Who even won?',
        'My babysitter was cheaper!',
        'Both still standing? Rude.',
        'I demand one more punch!',
        'So... now what?|Now we count.',
      )
      return out
    }
    const W = r.winner
    const L = W === 'a' ? 'b' : 'a'
    if (!W) {
      say('double', 1, null, 'BOTH?! At once?!', 'Is that allowed?', 'Everybody down!')
      return out
    }
    const e = b[W]
    say(
      'ko',
      1,
      W,
      'DID YOU SEE THAT?!',
      'KO! KO! KO!',
      'Best seat in the house!',
      "I'm never washing this ear!",
      'Timber!',
      'Lights out!',
      'Good night!|Sleep tight!',
      'And DOWN they go!',
      'I SCREAMED!',
      'Play it again! Play it again!',
      `${n[W]}! ${n[W]}! ${n[W]}!`,
      'Tell my kids about this!',
      'My popcorn! It went everywhere!',
      'Count to ten!|I can only count to six!',
    )
    if (e.hp >= 75) say('easy', 1, W, `${n[W]} barely got touched!`, 'That was a lesson!', 'Not even close!')
    if (e.hp <= 12) say('narrow', 1, W, 'By a WHISKER!', 'How is anyone still standing?', 'I aged ten years!')
    if (r.beats.length <= 7)
      say('fast', 0.97, null, 'Already?! I just sat down!', 'I blinked!|You missed it.', 'Speedy!')
    if (history(r, i, W, L).lowest < 30 && r.beats.some(q => q[L].hp - q[W].hp > 35))
      say('comeback', 1, W, 'WHAT A COMEBACK!', `I never doubted ${n[W]}!|You did.`, 'From nowhere!')
    return out
  }
  for (const s of ['a', 'b']) {
    about(s)
    const o = s === 'a' ? 'b' : 'a'
    const e = b[s]
    const v = b[o]
    const N = n[s]
    const O = n[o]
    const m = mood[s]
    const h = history(r, i, s, o)
    const mv = move(e.move)
    const first = i > 0 && !r.beats.slice(0, i).some(q => q.a.dmg || q.b.dmg)
    if (e.boo) {
      say(
        'thrown',
        1,
        null,
        'Bullseye!',
        'That was my lunch. Worth it.',
        'Now DO something!',
        'We did warn you!',
        'I never miss!',
        'Direct hit!',
        'Reload!',
        'I have been practising!',
        'Sorry! Not sorry!',
        'Good arm!|Thank you, I train.',
        'Hey, that was MINE!',
        'That is for wasting my evening!',
      )
      continue
    }
    if (m.level === 3) {
      say(
        'warning',
        1,
        null,
        'Ready... aim...',
        `Last chance, ${N}!`,
        "Don't make me throw this!",
        'My arm is getting tired!',
        'We are SO ready!',
        `I am looking at YOU, ${N}!`,
        'Three... two...',
        'Oh, it is throwing time.',
        'Pass me another one.',
        'Can I throw now?|Wait for it...',
        'I brought the big one.',
      )
      continue
    }
    if (m.level === 2) {
      say(
        'bored',
        0.95,
        null,
        'BORING!',
        'My nap was better!',
        'I skipped dinner for this!',
        'Is this a staring contest?',
        'I have seen snails fight faster!',
        'Wake me when it starts.',
        `Hello? ${N}? Anybody home?`,
        'Is it broken?|Try hitting it.',
        'I could be knitting right now.',
        'Yawn. YAWN!',
        'My grandma hits more often!',
        'Less dancing, more fighting!',
        {
          charge: ['We get it, you glow!', 'Less glowing, more punching!', 'Are you a lamp?'],
          rest: ['Nap time is over!'],
          nibble: ['Stop snacking!', 'Is this a picnic?'],
          block: ['Nice wall. Now hit something!', 'You can come out now!'],
          fly: ['Land the plane!', 'Get back down here!'],
          dash: ["It's a fight, not a jog!"],
          sidestep: ['Are you lost?', "It's a fight, not a waltz!"],
          dodge: ['Stop hiding!'],
          retreat: ['Wrong way!'],
        }[e.move] || [],
      )
      continue
    }
    if (e.limit)
      say(
        'limit',
        0.92,
        s,
        'Uh oh. UH OH.',
        `${N} is glowing. Run!`,
        'Is it hot in here?',
        'NOW it gets serious!',
        `Someone made ${N} angry!`,
        'The hair! Look at the HAIR!',
      )
    if (e.hp > 0 && e.hp <= 15 && v.dmg)
      say(
        'nearly out',
        0.88,
        s,
        `${N} can barely stand!`,
        `Hang in there, ${N}!`,
        "I can't look!",
        'One more and it is over!',
        'Get up get up get UP!',
        `Breathe, ${N}! Breathe!`,
        'Somebody bring a pillow.',
      )
    if (v.dmg && e.hp > 0 && e.hp <= 35 && v.hp >= 80)
      say(
        'beaten',
        0.6,
        s,
        'This is hard to watch.',
        `Do SOMETHING, ${N}!`,
        `${N} needs a hug.`,
        'Ref! REF!|There is no ref.',
      )
    if (e.splat)
      say(
        'wall',
        0.75,
        null,
        'Mind the wall!',
        'Who will pay for that wall?',
        'The wall wins again!',
        'Flat as a pancake!',
        'That left a mark. On the WALL.',
      )
    if (first && e.result === 'hit')
      say('first blood', 0.85, s, 'First one lands!', 'And we are OFF!', `${N} opens the show!`, 'Finally! Contact!')
    if (h.streak === 3)
      say(
        'streak',
        0.9,
        s,
        'Three in a row!',
        `${N} is on FIRE!`,
        `Stop, stop, ${O} is already sorry!`,
        'Who taught them that?!',
      )
    if (h.streak >= 4)
      say(
        'long streak',
        0.95,
        s,
        'They just keep GOING!',
        'Somebody stop this!|No! More!',
        `Has ${O} tried NOT getting hit?`,
      )
    if (e.result === 'hit') {
      if (e.dmg >= 40)
        say(
          'monster',
          0.97,
          s,
          'MY WHOLE BODY FELT THAT!',
          'Was that LEGAL?!',
          'They heard that in the next town!',
          'WHAT. A. HIT.',
        )
      else if (e.dmg >= 24)
        say(
          'big hit',
          0.9,
          s,
          'OOOF!',
          "That's gotta hurt!",
          'I felt that in my tail!',
          'Somebody call a vet!',
          'Again! Again!',
          'My TEETH hurt!',
          'That one had a name on it!',
          'Ow. For both of us.',
          'Right in the everything!',
          'Did you hear the CRUNCH?',
          'Put some ice on that.',
        )
      const L = {
        uppercut: [
          'To the moon!',
          'Bye bye!',
          'Check the ceiling!',
          'Going up!|Third floor, ladies wear.',
          'And... liftoff!',
          'Chin, meet fist!',
          'They will land by Tuesday.',
        ],
        sweep: [
          'Mind the ankles!',
          'Whoops-a-daisy!',
          'Who waxed the floor?',
          'Legs! Gone!',
          'Down goes the furniture!',
          'Nobody ever watches the feet!',
        ],
        grab: [
          'Put them down!',
          'Free flight!',
          'That was not a hug.',
          'Express delivery!',
          'Up we go... and down.',
          'Someone skipped the seatbelt.',
        ],
        fondue: [
          'Bit warm in here!',
          'My eyes!',
          'WHO gave them that?!',
          'Everybody saw that. In THREE towns.',
          'Well done. Literally.',
          'Sunglasses on!',
        ],
        jab: [
          'So many fists!',
          'I counted ten!',
          'Pat pat pat pat POW!',
          'Like rain on a roof!',
          'How many arms is that?',
          'Typing speed: excellent!',
        ],
        jump_kick: [
          'Special delivery!',
          'Boot to the snoot!',
          'From the TOP!',
          'Where did that come from?|Up there!',
          'Airmail!',
          'Feet first!',
        ],
        kick: [
          'Foot, meet tummy!',
          'What a kick!',
          'Right in the dinner!',
          'Such form! Such grace! OW!',
          'Boot-iful!',
          'Leg day paid off!',
        ],
        cheese_throw: ['Hey, throwing is OUR job!', 'Pew! Pew!', 'Good aim. Want a job?', 'Catch!|They did not catch.'],
        scrap: [
          `Is ${N} making this up?`,
          'Improv night!',
          'Was that... a plan?',
          'Ugly. But it counts!',
          'No idea, no problem!',
          'Just swing and hope!',
        ],
      }[e.move]
      if (L) say('hit ' + e.move, e.dmg >= 14 ? 0.6 : 0.4, s, L)
      if (e.flank) say('flank', 0.55, s, 'Behind you! ...too late.', 'Sneaky! I like it!', 'From the SIDE!')
      if (e.dive) say('dive', 0.6, s, 'Bird of prey!', 'Death from above!', 'Look out below!')
      if (e.move === 'grab' && ['block', 'parry'].includes(v.move))
        say('guard broken', 0.7, s, 'You cannot block a hug!', 'Guard? What guard?')
      if (e.dmg > 0 && e.dmg <= 4)
        say('tickle', 0.5, null, 'Was that a tickle?', 'I have had worse sneezes.', 'Harder!')
      if (v.move === 'charge')
        say(
          'caught charging',
          0.65,
          s,
          'Should have done that at home!',
          'Busy? Too bad!',
          'Never power up in traffic!',
        )
    }
    if (s === 'a' && v.result === 'hit' && e.result === 'hit')
      say(
        'trade',
        0.7,
        null,
        "They're BOTH losing!",
        'Ow. And ow.',
        'Fair trade!',
        'You get one! And YOU get one!',
        'Nobody thought of ducking?',
      )
    if (s === 'a' && e.result === 'whiff' && v.result === 'whiff')
      say(
        'both miss',
        0.8,
        null,
        'You BOTH missed?!',
        'They are fighting ghosts!',
        'Glasses! Glasses for everyone!',
        'Take turns, maybe?',
      )
    if (e.result === 'whiff') {
      if (e.move === 'fondue')
        say(
          'beam miss',
          0.96,
          o,
          'You missed. With a LASER.',
          'All that glowing for THIS?',
          'So close! To nothing!',
          'Somewhere, a tree is on fire.',
        )
      else if (h.misses >= 2)
        say(
          'miss again',
          0.75,
          o,
          'Missed AGAIN!',
          `${N}, open your eyes!`,
          'The air is winning this fight.',
          'Third time lucky?',
        )
      else
        say(
          'miss',
          0.45,
          o,
          'The air never stood a chance.',
          `${O} is over THERE!`,
          'Swing and a miss!',
          'Nice breeze!',
          'Wrong mouse! I mean, wrong place!',
          'Was that a warm-up?',
          'So close! Not really.',
          'You showed that air who is boss!',
        )
    }
    if (e.result === 'stuffed')
      say(
        'stuffed',
        0.5,
        o,
        'Too slow!',
        'Interrupted! How rude!',
        `${N} had a whole plan...`,
        'You snooze, you lose!',
        'Beaten to the punch! Ha!',
        'Hold that thought!',
      )
    if (e.result === 'parry')
      say(
        'parry',
        0.85,
        s,
        'Return to sender!',
        'NOPE!',
        'Uno reverse!',
        'Stop hitting yourself!',
        'Read like a book!',
        'Did you SEE those hands?',
        'No, thank you!',
        'Talk to the paw!',
      )
    if (e.result === 'dodged')
      say('dodge', 0.5, o, 'Where did they go?!', 'Now you see me...', 'Magic!|Speed.', 'Poof!', 'I blinked!')
    if (e.result === 'slipped' || v.result === 'slipped')
      say('slip', 0.5, e.result === 'slipped' ? s : o, 'Smooth!', 'Like butter!', 'Dancing shoes!')
    if (e.result === 'blocked')
      say(
        'block',
        0.4,
        o,
        `Good block, ${O}!`,
        'Knock knock!|Nobody home!',
        'Solid!',
        'Like punching a door!',
        'My knuckles hurt from watching!',
        `${O} built a wall!`,
      )
    if (e.result === 'healed')
      say(
        'snack',
        0.65,
        null,
        'Hey, share that!',
        'Is that MY lunch?',
        'Now I am hungry.',
        'Did you bring enough for everyone?',
        'Chew first! CHEW!',
      )
    if (e.result === 'interrupted')
      say(
        'snack lost',
        0.75,
        null,
        'Nooo, the snack!',
        'So rude!',
        'Five second rule!',
        'Never punch a mouse mid-bite!',
      )
    if (e.stunned && e.hp > 0)
      say(
        'down',
        0.4,
        o,
        'Five more minutes...',
        'Count the birdies!',
        'Stay down, it is nicer there!',
        'The floor is comfy, huh?',
        `Rise and shine, ${N}!`,
      )
    if (h.same === 3 && e.move !== 'stunned')
      say(
        'same move',
        0.6,
        null,
        `${mv}? AGAIN?`,
        'We have seen that one!',
        `Does ${N} know another move?`,
        'I could do this one by now!',
        'If it works, it works!',
      )
    if (h.same >= 4 && e.move !== 'stunned')
      say(
        'same move forever',
        0.8,
        null,
        `${mv}, ${mv}, ${mv}...`,
        'Somebody turn the page!',
        'I am seeing double. Quadruple!',
      )
    if (e.move === 'fly' && e.air)
      say(
        'fly',
        0.4,
        s,
        'No fair, I want wings!',
        'How is that allowed?',
        'Look, no strings!',
        'Weather up there?|Cloudy!',
        'Wave to us!',
      )
    if (e.move === 'charge')
      say(
        'charge',
        0.3,
        s,
        "They're glowing. Do we worry?",
        'I can feel my fur standing up!',
        'Something BIG is coming!',
        'Is it done? Is it ready?',
        'It tingles!',
      )
    if (e.power >= 8) say('power', 0.55, s, 'How is it still going UP?', 'My meter broke!', `Do not make ${N} sneeze!`)
    if (e.st <= 1 && !e.stunned)
      say('tired', 0.35, null, `${N} is out of breath!`, 'Water! Get them water!', 'Same, honestly.')
  }
  const low = Math.max(b.a.hp, b.b.hp)
  if (low <= 30 && low > 0)
    say(
      'knife edge',
      0.9,
      null,
      'Next hit wins!',
      'I am chewing my tail!',
      'Either! It could be either!',
      'Nobody breathe!',
    )
  else if (i > 5 && Math.abs(b.a.hp - b.b.hp) <= 4)
    say('close', 0.5, null, 'It is SO close!', 'You could not fit a whisker in there!', 'I cannot pick a side!')
  if (gap >= 7)
    say(
      'far',
      0.45,
      null,
      'Are they still in the same fight?',
      'Closer! Get closer!',
      'Should we introduce them?',
      'Use your inside feet!',
    )
  if (gap <= 1 && quietBeat)
    say('nose', 0.45, null, 'Now kiss!|EW!', 'Personal space!', 'So close and nothing happened!')
  if (i === 11)
    say(
      'meltdown',
      0.93,
      null,
      'Here we go!',
      'Finish it! FINISH IT!',
      'This is the good part!',
      'It is getting HOT!',
      'Nobody leaves now!',
      'Last call for heroes!',
    )
  if (i === 15)
    say(
      'overtime',
      1,
      null,
      'OVERTIME?! I have work tomorrow!',
      'More fight, same price!',
      'Still?! STILL?!',
      'My bedtime was an hour ago!',
      'Somebody has to fall over!',
    )
  if (passing != null && PASSING[scene]?.[passing]) say('passing', 0.55, null, PASSING[scene][passing])
  if (quietBeat) say('place', 0.3, null, PLACE[scene])
  if (quietBeat)
    say(
      'small talk',
      0.28,
      null,
      'Is it lunch yet?',
      'Your ear is in my face.|Your FACE is in my ear.',
      'I would have ducked.',
      'My cousin could do that.|Your cousin is a hamster.',
      'Who brought the baby?',
      'Pass the snacks!',
      'I am SO calm right now.',
      'You are blocking my view!',
      'What did I miss?|Everything.',
      'I like the blue one.|There is no blue one.',
      'This is better than telly.',
      'Stop kicking my seat!',
      'Do we clap now?',
      'I know a fighter.|No you do not.',
      'Can they hear us?|HELLO!',
    )
  return out
}

/** The same line about the other fighter is still the same line. */
export const plain = (line, n) =>
  line
    .split(n.a)
    .join('*')
    .split(n.b)
    .join('*')
    .toLowerCase()
    .replace(/[^a-z*|]+/g, ' ')
    .trim()

/** Chooses one topic: the loudest ones always win, the rest take turns by weight. said: this match, never repeated. heard: earlier
 * matches in this browser, avoided while there is anything else. When a topic has run dry the crowd says something else, or nothing. */
export function choose(topics, u, said, heard, n) {
  const without = (...sets) =>
    topics
      .map(t => ({
        ...t,
        w: t.w - (said.has('#' + t.key) ? 0.12 : 0),
        lines: t.lines.filter(l => !sets.some(q => q.has(plain(l, n)))),
      }))
      .filter(t => t.lines.length)
  const all = without(said)
  const pool0 = without(said, heard)
  const top0 = Math.max(0, ...all.map(t => t.w))
  const pool = pool0.some(t => t.w >= top0 - 0.06) ? pool0 : all
  if (!pool.length) return null
  const top = Math.max(...pool.map(t => t.w))
  const near = pool.filter(t => (top >= 0.85 ? t.w >= top - 0.06 : t.w >= top - 0.32))
  let x = u() * near.reduce((a, t) => a + t.w ** 2, 0)
  let t = near.at(-1)
  for (const q of near)
    if ((x -= q.w ** 2) <= 0) {
      t = q
      break
    }
  const line = t.lines[Math.floor(u() * t.lines.length)]
  const [text, reply] = line.split('|')
  return { ...t, line, id: plain(line, n), text, reply }
}
