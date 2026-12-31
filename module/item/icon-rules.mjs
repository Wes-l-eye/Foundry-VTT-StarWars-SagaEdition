/**
 * Which of the painted icons (icon/painted) fits an item, by its name first and by its kind second.
 * Rules are read from the top; the first that matches wins. A kind may list several icons: an item always gets the
 * same one of them, chosen from its name, so that a long list doesn't show one picture over and over.
 */

const rule = (pattern, ...icons) => [new RegExp(pattern, "i"), icons];

/** A rule for the start of a word, so that "Recovery" isn't read as cover. */
const word = (pattern, ...icons) => rule(`\\b(?:${pattern})`, ...icons);

/** Words in the names of feats, talents, species traits and Force techniques. */
const ABILITIES = [
    word("(extra |fast |improved )?second wind", "second-wind"), word("cybernetic surgery|biotech surgery|surgical", "surgery"), word("quick draw|lightning draw|fast draw", "quick-draw"), word("disarming (charm|scream)|disturbing presence", "charm"),
    word("studio musician|musical", "musician"), word("nature'?s? (specialist|priest)", "plant-surge"),
    // The Force
    word("lightning|electroshock|taser", "lightning"), word("telekin|move (light )?object|levitat|rearrange", "move-object"),
    word("force (thrust|push|blast|slam|exertion)|repulse|ballistak", "force-push"), word("force grip|choke|crushing grip", "grip"),
    word("mind trick|illusion|hypno|mesmeri|dominate mind|beguil|masquerade|alter(ed)? (mind|memor)", "mind-trick"),
    word("vital transfer|healing (hands|touch)|\\bheal(ing|er|s)?\\b(?!.*surge)", "vital-transfer"),
    word("force speed|burst of speed", "force-speed"), word("force (shield|fortification|ward)|circle of shelter", "force-shield"),
    word("presci|foresight|farse|visions?\\b|precog|premonition|forewarn|sense danger|bad feeling|clairvoy|deep sight|foreknow", "foresight"),
    word("cryok|\\bcold\\b|arctic|frost|\\bice\\b", "cryokinesis"), word("combust|pyro|\\bfire (blast|breath)|burning|\\bflames?\\b", "combustion"),
    word("whirlwind attack", "whirlwind-attack"), word("whirlwind|\\bwind|storm", "whirlwind"), word("plant|nature|botan|terraform|forest|\\btree\\b(?! climber)", "plant-surge"),
    word("force stun|stasis|malacia|morichro", "stasis"), word("curse|alchem|ichor", "curse"), word("scream|bellow|screech|sonic", "force-scream"),
    word("force projection|doppel|\\bdouble agent|phase", "projection"), word("technometr|mechu-deru|machine|tech(nical|nology)? (affin|expert)", "technometry"),
    word("telepath|empath|rapport|bond\\b|\\blink(ed)?\\b|soulmate|mind link|sharing", "telepathy"),
    word("holocron|archiv|lore\\b", "holocron"), word("meditat|calm|seren|trance|placid|stoic|tranquil|focus(ing)? (ritual|the mind)", "meditation"),
    word("force light|light side|purif|cleans", "force-light"), word("dark side|dark (inspiration|healing|preserv|scourge|presence)|evil|vile", "dark-side"),
    word("dark(ness)? (dweller)|shadow|gloom|obscur|\\bfog\\b|smoke|silhouette", "shadow-fog"),
    word("drain|siphon|wither|leech|consum|vampir", "drain"), word("sever|shatter|breach|break(er|ing)?\\b|sunder|destroy", "shatter"),
    // Rage and fear
    word("rage|berserk|fury|furious|hatred|frenzy|savage|bloodthirst|wrath|unleash|temper(ed)? aggress|ferocious|aggressive", "dark-rage"),
    word("fear(less)?\\b|fright|dread|terror|horrif|oppression|demorali|unnerv|haunt|ominous", "fear"),
    // Blades
    word("deflect|redirect shot|riposte|parry", "deflect"), word("lightsaber (throw|return)|thrown lightsaber|saber throw", "blade-throw"),
    word("lightsaber (defense|form)|soresu|makashi", "blade-guard"), word("lightsaber|juyo|vaapad|djem so|shien|ataru|niman|jar'kai|shii-cho|sokan|trakata|dun moch|\\bsaber\\b", "blade-duel", "blade-strike", "blade-whirl", "blade-thrust", "twin-blades"),
    // Close fighting
    word("dual weapon|two-weapon|twin (attack|strike|shot)|double weapon", "dual-wield"),
    word("cleav|wide swing|mighty swing|axe\\b", "cleave"), word("backstab|sneak attack|stab\\b|dirty (trick|fight)|low blow", "backstab"),
    word("grab|grappl|\\bpin\\b|crush|wrestl|hold (fast|on)|clinch", "grapple"),
    word("martial arts|unarmed|k[a_'’]?tara|k[_'’]?thri|t(e|ä|\\ufffd)r.s k.si|echani|stava|hijkata|tae-jitsu|wrruushi|verdanaian|lapti nek|codruese|\\bstyle\\b", "martial-arts"),
    word("kick|stomp|trample", "kick"), word("punch|fist|knock(out| heads)|haymaker|brawl|stagger(ing)? attack|slam", "fist"),
    word("bantha rush|charg(e|ing)|\\brush\\b|onslaught|blitz|run(ning)? (down|over)|bull", "charge"),
    word("disarm|weapon away", "disarm"), word("\\btrip\\b|sweep(?!ing (fire|shot))|topple|takedown|unbalanc|off-balance|throw down", "trip"),
    word("whirl|spin|circle\\b", "whirlwind-attack"), word("critical|triple crit|vital (strike|point)|weak point|find (openings|the mark)|exploit weak|deathstrike|fatal|deadly|killing|lethal|execut|devastat", "critical"),
    word("(double|triple|rapid|multi|flurry|accelerated|relentless|combo).*(attack|strike|blow)|flurry|attack combo|extra attack", "double-strike"),
    word("power attack|power(ful)? (strike|blow)|mighty|hammer|smash|bone crush|severing|heavy hitter|momentum|brutal|destructive", "power-strike"),
    word("melee|blade|sword|knife|dagger|impale|swordsm", "blade-thrust", "knife", "blade-strike"),
    // Shooting
    word("autofire|spray|suppress|barrage|covering fire|area|strafe|sweeping (fire|shot)", "suppress", "autofire"),
    word("burst fire|burst|rapid shot|quick shot|multi-target|fire-?link", "burst-fire"),
    word("quick draw|lightning draw|fast draw|holster", "quick-draw"), word("point.?blank|close (quarters|range)|zero range", "point-blank"),
    word("snip(e|er|ing)|deadeye|marksman|far shot|long.?range|distant", "sniper-perch", "sniper"),
    word("\\baim|precise|accura|careful shot|steady|pinpoint|target acqui|bullseye|geometry|ranged flank", "steady-aim"),
    word("pistol|gunsling|trick shot|ricochet|trigger", "pistols"), word("grenad|throw(er|n|ing)?\\b", "grenade-throw"),
    word("explosi|demoli|bomb|blast|detonat|shaped charge", "explosion"), word("rifle|carbine|shot\\b|shoot|gunner|blaster", "rifle-shot"),
    // Defense
    word("cover|entrench|trench|barricade|bunker", "cover"),
    word("evasion|dodg|elus|uncanny|slip(ped|pery)?|tumble|artful|avoid|duck", "dodge"),
    word("block|melee defense|intercept", "block"), word("shield", "shield-wall"),
    word("second wind|recover|vitality|surge|resurg|breath|refresh|rejuven|catch your", "second-wind"),
    word("regenerat|fast healing|mend", "regenerate"),
    word("protect|bodyguard|guardian|defend(er)?\\b|harm's way|sacrific|safeguard|ward\\b|watch.?(ful|man)", "guardian"),
    word("damage (reduction|threshold|conversion)|tough|thick skin|hard(y|iness)|natural armor|carapace|plating|durab|armor(ed)? (mastery|augment)|resilien(t|ce)$|juggernaut", "tough"),
    word("endur|persever|never surrender|unstoppable|tireless|keep (going|fighting)|die hard|stay up|last stand|unbowed|indomitable|shake it off|fight through|determin|persist|grit|condition(ing)?\\b", "endure"),
    word("poison resist|toxic resist|radiation|immunit|resist|fortitude|inborn", "resist"), word("defens|guard\\b|wary", "block"),
    word("poison|toxin|venom", "poisoner"), word("reflex|react(ion|ive)|initiative|instinct|combat reflex|quick(ness)?\\b|alert", "reaction"),
    // People
    word("inspir|rally|encourag|hope|bolster|ignite|zeal|fervor|battle anthem|\\bbattle cry", "rally"),
    word("commander|command|order(s|ly)?\\b|leader|officer|direct(ing)?\\b", "command"),
    word("tactic|strateg|battle (analysis|plan)|assess|master ?mind|outmaneuver|flank|formation", "tactics"),
    word("squad|trooper|platoon|soldier|militar|recruit|veteran|warrior heritage|army|militia", "squad"),
    word("coordinat|assist|aid another|team|cooperat|ally|allies|unified|together|ensemble|followers?\\b|companion", "teamwork"),
    word("presence|speech|oratory|persua|charm|charis|silver tongue|soothing|pheromone|seduc|allure|likeable", "charm"),
    word("diplom|negotiat|bargain|haggl|treaty|peace|mediator|trade|merchant", "negotiate"),
    word("senator|politic|bureaucr|red tape|noble|heritage of|lineage|aristo", "diplomat"),
    word("wealth|money|rich|bribe|credit|fund|greed|resources|financ", "wealth"),
    word("connection|contact|network|influence|favor|friends", "negotiate"),
    word("intimidat|imposing|glare|menac|visage|weaken resolve|cower|bully|threat", "intimidate"),
    word("decei|decept|bluff|liar|lie\\b|cunning|trick|fool|disguis|impersonat|\\bfeint|mask|innocuous|unassum|double-?cross|con artist", "deceive"),
    word("treacher|betray|traitor|disgrace|infam|notor|scandal", "treachery"), word("fortune|luck|fate|destiny|chance|gambit|odds|risk", "luck"),
    word("gambl|sabacc|card|wager|bet\\b", "gamble"), word("smuggl|conceal|hidden (pocket|compart|cargo)|contraband|cargo", "smuggle"),
    word("bounty|hunt(er|ing)?\\b|prey|quarry|nowhere to hide|relentless pursuer|notorious|ruthless", "bounty"),
    word("steal|thie(f|very)|sleight|pickpocket|larcen|nimble (hands|fingers)", "deceive"),
    word("spy|espionage|informer|informant|intelligence$|covert|sabacc face|surveil", "spy"),
    // Scouting
    word("stealth|sneak|hide\\b|hidden|unseen|silent|quiet|invis|ghost|vanish|cloak", "stealth"),
    word("camoufl|blend|chameleon", "camouflage"), word("track(er|ing|s)?\\b|trail|pursuit|scent\\b", "track"),
    word("percept|observ|sentry|sharp (eyes|senses)|keen (eye|sight)|lookout|spotter|scout|acute|expert track|awareness|search|heightened", "lookout"),
    word("darkvision|low-light|night|\\bvision\\b|eye variation", "low-light"),
    word("surviv|wilderness|forag|desert|dune|outer rim|environment|climate|hardship", "survival"),
    word("navigat|astrogat|hyperspace|route|maze|explor|jump(master)?.*(space)", "navigate"), word("climb|brachiat|scal(e|ing)\\b", "climb"),
    word("trap|snare|ambush|lure", "snare"), word("jump|leap|bound\\b", "leap"), word("jet ?pack|rocket|flight|fly\\b", "jet-trooper"),
    word("running|sprint|fleet-footed|speed|swift|fast|mobil|skirmish|hit and run|movement|stride|walking|hasty", "running"),
    word("acrobat|agil|nimble|flexib|balance|dexter|graceful?|contort", "agility"), word("diving|dive|evasive", "diving"),
    // Know-how
    word("medic|surg(ery|ical)|treat|first aid|doctor|stabil|steady hand|bacta|patient", "medicine"), word("stim|inject|drug|pharma", "syringe"),
    word("cyber(net)?|implant|prosthe|bioni", "cyber-arm"), word("biotech|shaper|graft|shaping|bio", "bio-graft"), word("clon(e|ing|er)", "cloner"),
    word("slic(e|er|ing)|hack|computer|encrypt|interface|spike|virus|override|trace", "slicer"),
    word("saboteur|sabotag|disable(r)?\\b|booby|malfunction", "sabotage"),
    word("droid|logic upgrade|binary mind|processor", "robot-mind"),
    word("repair|jury-?rig|mechanic|tinker|fix|gearhead|tool|patch|maint|scaveng|salvage|recycl", "mechanic"),
    word("engineer|designer|craft|builder|construct|modif|invent|shipwright|prototyp|fabricat|tech (specialist|savvy)", "engineer"),
    word("scien|research|laborat|experiment|analy", "scientist"),
    word("skill|train(ed|ing)?\\b|practice|proficien|focus\\b|mastery|weapon speciali", "training"),
    word("knowledge|educat|scholar|learn|recall|linguist|language|studi|wealth of|learned|academ|well-informed|student|instruct|teach|mentor", "knowledge"),
    word("intellig|genius|logic|reason|mind|mental|brain|think|deduc|clever|insight|wits", "intellect"),
    // Ships and mounts
    word("dogfight|wingm|squadron", "dogfight"), word("missile|torpedo|ordnance", "missiles"),
    word("vehic|pilot|full throttle|juke|spacehound|starship|ship\\b|spacer|cockpit|flyer|throttle", "ace", "starfighter", "vehicle-combat"),
    word("turret|cannon", "turret"), word("mount(ed)?\\b|rider|ride\\b|riding|herder", "mounted-combat"),
    word("beast|animal|tam(e|er)\\b|creature|familiar\\b", "tamer"),
    // Bodies
    word("claw|talon|rend\\b|scratch", "claw"), word("bite|teeth|fang|tusk|jaw|maw", "fangs"), word("horn|gore\\b", "horned-beast"),
    word("tail", "tail"), word("tentacle|trunk|lekku", "tentacles"), word("swim|aquatic|amphib|underwater|webbed|fins?\\b", "swim"),
    word("wing|soar", "wings"), word("extra arms?|additional arms|multiple limbs|four arms", "four-arms"), word("skin|scales?\\b|hide$", "scales"),
    word("antenna|insect|hive|swarm|cilia", "hive-mind"), word("scent|smell|snout|canine", "scent"), word("hear(ing)?|ear\\b|echo", "hearing"),
    word("burrow|subterran|dig\\b", "burrow"), word("roar|howl", "roar"), word("strength|strong|muscle|brute|might", "strength"),
    word("iron will|unwaver|unswerv|willpower|resolve|resolute|stubborn|conviction|mental fort|will\\b", "iron-will"),
    word("faith|devot|pray|oath|pious|convert|vow|believ|loyal|zealot|prophet", "faith"),
    word("heritage|ancestr|tribal|primitive|ritual|tattoo|elder|ancient", "heritage"), word("music|song|sing|compos|mime|storytell|banter|perform", "musician"),
    word("escape|free(dom)?\\b|prison|fugitive|flee|retreat|withdraw|unhinder", "prison-break"), word("rebel|revolt|uprising|incite", "banner"),
    word("investig|clue|interrogat|detect|question|profil", "investigate"), word("intuit|wise|wisdom|sage|perceiv", "wisdom")
];

/** Feats whose names use none of those words. */
const FEATS = [
    rule("armor proficiency \\(light", "light-vest"), rule("armor proficiency \\(medium", "medium-plate"), rule("armor proficiency \\(heavy", "heavy-plate"), rule("exotic weapon", "exotic-blade"),
    rule("weapon (proficiency|focus|finesse)|improvised weapon", "vibro-axe", "blaster-rifle", "blade-thrust"), rule("skill challenge", "strengthened"), rule("skill (training|focus|mastery)", "training"), rule("talent", "star-default"),
    rule("force training", "holocron"), rule("force sens|sense force", "discovery"), rule("force (boon|readiness|weapon|regimen|adept)|the force|ritual|erudit", "unity", "blessed", "focus-crystal"), rule("jedi|jee-dai|exile", "temple"),
    rule("mandalorian", "helmet"), rule("rim\\b|region|colonies|core\\b|worlds?\\b", "navigate"), rule("metamorph|familiar face", "alien-faces"), rule("coward|halt|cornered|pacifist|overlooked", "exile"), rule("crossfire|return fire|flood of fire", "suppress"),
    rule("fl.che|flourish|wicked|hobbling|sadistic", "blade-thrust"), rule("gaderffii|haft|grip", "club"), rule("lanvarok|bug\\b", "sling"), rule("(erratic|moving) target|impetuous|turn and burn|hyperblazer", "evade"), rule("whiner|voice|tonal|hand gestures|confusion", "language"),
    rule("drag|roper|pincer", "grapple-hook"), rule("tech\\b|technician|signature device|node|methodical", "engineer"), rule("farmer|core\\b", "world-farm"), rule("carous|brew", "musician"), rule("upbringing|scion|name|subspecies|kaminoan", "kin"), rule("punish|justice", "gladiator"),
    rule("assault|attack|strike|follow through|collateral|brutish|warrior|fighting", "fist", "power-strike", "charge", "gladiator"), rule("confiden|success|committed|personality|pride|stand tall|preparedness", "strengthened", "medal"), rule("maneuver", "tactics"), rule("curios|archaeolog|secret", "explorer"), rule("beak", "raptor"), rule("death", "dead")
];

/** Species traits, and the entries that describe a character or say where something comes from. */
const TRAITS = [
    rule("creations|homebre?w|web enhancement|species$", "creation"), rule("colossal|station|cruiser|frigate|crew|passengers", "capital-ship"), rule("gargantuan|huge|\\blarge|reach", "giant"), rule("tiny|small|fine$|diminutive", "tiny"), rule("^medium$|variable size", "species-human"),
    rule("\\bage$|old$|child|adult|venerable|matur", "event"), rule("constitution|sturdy|physiolog|high-gravity|hit points", "constitution"), rule("recuperat|healer|hibernat", "vital-transfer"), rule("shapeshift", "alien-faces"), rule("force", "discovery"), rule("dark", "dark-side"), rule("natural weapons", "claw"), rule("athletic", "strength"),
    rule("hover", "hovering"), rule("sensor|cones|energy reading", "sensor-dish"), rule("weapon|sidearm", "vibro-axe"), rule("equipment|food", "backpack"), rule("bonus|share talent|score|level|tested", "star-default"), rule("confus|unexpected|startle|surprise", "staggering"), rule("appearance|unsettl|striking|xenophob", "charlatan"), rule("mute", "silenced"),
    rule("intellect|sapien|curios", "intellect"), rule("work|artisan|driven|productive", "occupation"), rule("culture|warrior", "heritage"), rule("spirit|pacif|unflinch|authority", "iron-will"), rule("serpent|lockbite", "fangs"), rule("target|mark|suspect", "marked"), rule("swindle|infiltrat|temptation", "deceive"), rule("roller|accelerat", "speed-boot"), rule("failures", "sabotage"), rule("delay", "endure")
];

/** Talent trees, for talents whose own name says nothing. */
const TREES = [
    rule("jedi (guardian|battlemaster|weapon master)|lightsaber", "blade-guard", "blade-duel", "blade-strike", "deflect", "blade-whirl"),
    rule("jedi consular|jedi instructor", "teacher", "meditation", "negotiate", "blade-guard"), rule("jedi sentinel|jedi shadow", "stealth", "blade-hilt", "force-disarm"),
    rule("jedi watchman|jedi investigator", "investigate", "foresight"), rule("jedi healer", "vital-transfer"), rule("jedi artisan|force item", "focus-crystal", "crystal-blue", "blade-hilt"),
    rule("jedi archivist|agent of ossus", "holocron"), rule("jedi refugee|exile|outsider", "exile"), rule("jedi", "temple", "blade-guard"),
    rule("sith alchemy", "dark-relic", "curse"), rule("sith commander", "sith-command", "dark-side"), rule("^sith|dark side devotee|krath|disciple of twilight|believer", "dark-side", "curse", "inquisitor"),
    rule("dark side", "dark-side", "drain", "dark-rage"), rule("inquisitor|force hunter|blackguard", "inquisitor"), rule("light side", "force-light", "devotion"),
    rule("^alter", "move-object", "force-push", "unity"), rule("^control", "meditation", "trance"), rule("^sense", "foresight", "watching"),
    rule("telepath", "telepathy"), rule("guardian spirit", "spirit"), rule("midi-chlorian", "unity"), rule("mystic|force adept|matukai|tyia|chalactan", "unity", "focus-crystal", "meditation"),
    rule("dathomiri", "witch"), rule("felucian", "shaman"), rule("nature priest", "plant-surge"), rule("baran do|gand findsman|luka sene", "foresight", "alien-masked"),
    rule("white current|b'omarr", "trance", "hidden"), rule("shaper of kro var", "whirlwind", "combustion", "cryokinesis"), rule("ember of vahl", "combustion"),
    rule("aing-tii|sorcerer of tund|jal shey|keetael", "arcane-shield", "focus-crystal"), rule("iron knight", "crystal-blue"), rule("knight's armor|knight's resolve", "knight"),
    rule("korunnai|beastwarden|warden of the sky|tamer", "tamer", "rider"), rule("order of shasa", "swim"), rule("je'daii|kilian ranger", "explorer"), rule("jensaarai|morgukai|force warrior", "knight", "blade-guard"),
    rule("bando gora|genoharadan|assassin|seyugi|mistryl", "assassin", "knife"), rule("malkite", "poisoner"),
    rule("gunslinger|pistoleer", "pistols", "quick-draw"), rule("carbineer|weapon specialist|weapon master", "rifle-shot", "burst-fire", "critical"),
    rule("sharpshooter", "sniper-perch", "steady-aim"), rule("commando", "squad", "suppress", "sabotage"), rule("run and gun", "running"), rule("brawler|shockboxer|brute squad", "fist", "grapple"),
    rule("martial|ter.s k.si|unarmed", "martial-arts", "kick"), rule("melee|duelist|fencing", "blade-duel", "blade-thrust", "twin-blades"), rule("gladiator|smashball", "gladiator"),
    rule("armor specialist|mandalorian", "heavy-plate", "helmet"), rule("critical", "critical"), rule("vanguard|advance patrol|trooper|mercenary|warrior|veteran", "squad", "charge", "endure"),
    rule("jumptrooper|rocket jumper", "jet-trooper"), rule("military tactics|squad leader|anticipation|fugitive commander", "tactics", "command"), rule("military engineer|procurement", "engineer", "sabotage"),
    rule("ambusher", "snare"), rule("protection|loyal protector", "bodyguard", "guardian"), rule("recklessness|unpredictable|improviser", "dark-rage", "luck", "mechanic"),
    rule("leadership|inspiration|naval officer|exceptional", "command", "rally", "speech"), rule("influence|ideologue|revolution|recruit|provocateur", "speech", "rally", "banner"),
    rule("lineage|senator", "nobility", "diplomat"), rule("mastermind|intrigue", "tactics", "deceive"), rule("corporate|merchant", "wealth", "merchant"),
    rule("infamy|enforcement|law enforcement", "intimidate", "bounty"), rule("bounty", "bounty", "track"), rule("fortune|gambling|misfortune", "luck", "gamble"),
    rule("trickery|collaborator|opportunist|disgrace|cowardice", "deceive", "treachery"), rule("spy|espionage|bothan|infiltration|surveillance", "spy", "stealth", "camera"),
    rule("smuggling|spacer|fringer|outlaw", "smuggle", "freighter", "scoundrel"), rule("pirac|pirate|privateer|brigand|blazing chain|blockade", "pirate", "capital-ship"),
    rule("slicer", "slicer", "computer"), rule("mechanic|outlaw tech|sabotage", "mechanic", "engineer", "sabotage"), rule("advanced medicine|treatment", "medicine", "surgery", "syringe"),
    rule("science", "scientist"), rule("cloner", "cloner"), rule("implant", "cyber-arm", "spine-implant"), rule("yuuzhan|shaper|amphistaff", "bio-graft", "exotic-blade"),
    rule("squadron|wingman", "dogfight", "starfighter"), rule("pilot", "ace", "evade", "starfighter"), rule("gunner|turret", "turret", "laser-cannon"), rule("hyperspace", "hyperspace", "navigate"),
    rule("camouflage", "camouflage", "stealth"), rule("awareness|reconnaissance", "lookout"), rule("pathfinder|scout|survivor|explor", "survival", "explorer", "navigate"),
    rule("1st-degree", "medical-robot"), rule("2nd-degree", "repair-robot"), rule("3rd-degree", "humanoid-robot"), rule("4th-degree", "war-robot"), rule("5th-degree", "labor-robot"),
    rule("elite droid", "assassin-robot"), rule("autonomy|override", "robot-mind"), rule("droid", "robot-eye", "robot-hand", "humanoid-robot"), rule("superior skills|versatility|skill challenge", "training", "knowledge")
];

const POWERS = {
    "Force Slam": "force-push", "Inspire": "rally", "Saber Swarm": "double-strike", "Convection": "fire", "Siphon Life": "drain", "Phase": "projection",
    "Deflecting Slash": "deflect", "Negate Energy": "resist", "Falling Leaf Strike": "leap", "Tempered Aggression": "blade-strike", "Force Disarm": "force-disarm", "Slow": "weakened",
    "Glowball": "creation", "Unbalancing Block": "block", "Contentious Opportunity": "critical", "Fluid Riposte": "blade-duel", "Call Swarm": "hive-mind", "Concentration": "meditation",
    "Malacia": "stunned", "Sith Word": "language", "Flowing Water Cut": "blade-whirl", "Ichor Creation": "poisoned", "Detonate": "explosion", "Thought Bomb": "arcane-shield",
    "Surge": "leap", "Vornskr's Ferocity": "roar", "Valor": "strengthened", "Force Blast": "projection-blast", "Energy Resistance": "energy-shield", "Kinetic Combat": "blade-throw",
    "High Ground Defense": "blade-guard", "Mind Shard": "intellect", "Resist Force": "iron-will", "Corruption": "corruption", "Lightning Burst": "electricity", "Drain Energy": "power-cell",
    "Obscure": "blinded", "Battle Strike": "blade-thrust", "Morichro": "asleep", "Crucitorn": "endure", "Disarming Slash": "disarm", "Inertia": "agility", "Hawk-Bat Swoop": "raptor",
    "Falling Avalanche": "cave-in", "Ionize": "ion-cannon", "Cloak": "cloak", "Inflict Pain": "hurt", "Rising Whirlwind": "whirlwind-attack", "Force Track": "track", "Chant of Resurrection": "witch",
    "Barrier of Blades": "twin-blades", "Rebuke": "resist", "Ballistakinesis": "missiles", "Circle of Shelter": "guardian", "Shien Deflection": "deflect", "Memory Walk": "trance",
    "Destruction": "destruction", "Deadly Sight": "watching", "Dark Transfer": "corruption", "Wound": "bleeding", "Sarlacc Sweep": "cleave", "Hatred": "inquisitor",
    "Pushing Slash": "power-strike", "Unhindered Charge": "charge", "Instill Turmoil": "hive-mind", "Makashi Riposte": "blade-duel", "Enlighten": "blessed", "Conjure Doubt": "deceive",
    "Rearrangement": "rearrange", "Gaze of Darkness": "night-hunter", "Levitate": "hovering", "Intercept": "reaction", "Blind": "blinded", "Stagger": "staggering", "Fold Space": "hyperspace",
    "Twin Strike": "dual-wield", "Force Stun": "stunned", "Rend": "shatter", "Swift Flank": "running", "Sith Curse": "curse", "Assured Strike": "steady-aim", "Conduction": "electricity",
    "Draw Closer": "grapple", "Pass the Blade": "blade-hilt", "Force Whirlwind": "whirlwind", "Force Storm": "storm", "Shadow Fog": "shadow-fog", "Force Lightning": "lightning", "Sever Force": "shatter"
};
Object.assign(POWERS, {"Force Blast": "force-push", "Rearrangement": "move-object", "Force Slam": "falling"});

const MANEUVERS = [
    rule("engine hit|afterburn", "engine"), rule("thruster", "thruster"), rule("shield (group|trio)|angle deflector", "shield-generator"), rule("shield hit", "energy-shield"),
    rule("target (lock|sense)|i have you now", "target-lock"), rule("missile defense|counter", "turret"), rule("explosive|devastating", "explosion"), rule("shadow bomb", "torpedo"),
    rule("formation|attack pattern|ackbar", "dogfight"), rule("skim", "capital-ship"), rule("overwhelming|intercept", "laser-cannon"), rule(".", "evade", "starfighter")
];

const WEAPONS = [
    rule("lightwhip|whip", "whip"), rule("e-web|repeating|laser (prototype|handcannon)", "repeater"), rule("saberdart|dart(er)?\\b|dart |needle", "dart"), rule("lightsaber pistol", "ion-gun"), rule("pike|spear|\\blance|vibrolance|harpoon|atlatl|electropole|wan-shen", "spear"),
    rule("staff|zhaboka", "staff"), rule("double-bladed|double vibro|guard shoto", "twin-blades"), rule("darksaber|sith sword|sith lanvarok|massassi", "cursed-blade"),
    rule("retrosaber|archaic light|crossguard", "blade-hilt"), rule("lightfoil|dueling light", "blade-thrust"), rule("lightsaber|lightfoil|shoto", "energy-sword"),
    rule("\\bnet|razor-net|electronet|snare|stokhli", "net-gun"), rule("whipcord|ascension|garrote|chain|rope|\\bbola\\b", "grapple-hook"),
    rule("bowcaster|crossbow|energy bow|boltcaster|quarrel", "energy-bow"), rule("bow\\b", "bow"), rule("sling|ball|cesta|darkstick|bug", "sling"),
    rule("flame ?knife|fire blade", "blade-strike"), rule("flame|incinerat", "flamethrower"), rule("rocket|missile|torpedo|mortar|launcher|projectile", "launcher"), rule("grenade launcher", "launcher"),
    rule("shield", "hand-shield"), rule("gauntlet|glove|claws?|knuckle", "gauntlet"), rule("knife|dagger|bayonet|shyarn|vibrodagger", "knife"), rule("axe|arg'garok|saw|cleaver", "vibro-axe"),
    rule("deathhammer", "heavy-pistol"), rule("mace|club|baton|hammer|crop|prod|shock stick|gaderffii|tool|ram\\b", "club"), rule("amphistaff|skullblade|sickle|hook|tehk|ryyk|fira|fi'lang|wingblade", "exotic-blade"),
    rule("sword|blade|rapier|vibro", "sword-pommel", "vibro-axe"),
    rule("cryoban|carbonite", "frozen"), rule("smoke|gas ", "poison-gas"), rule("virus|jelly|bacterio", "disease"), rule("radiation", "radiation"), rule("flash|stun grenade", "point-blank"),
    rule("incendiary", "fire"), rule("detonator|remote|energy ball", "detonator"), rule("laser trip", "laser-grid"), rule("wire", "snare"), rule("mine\\b|inhibitor", "mine"),
    rule("explosive|detonite|trigger|bomb", "explosive-charge"), rule("\\bion|\\bd?emp\\b|disruptor|neural|pulse|electro", "ion-gun"), rule("sonic|sound|espo mortar", "force-scream"),
    rule("slugthrower|black-powder|shotgun|scattergun|ripper|flechette|shatter|rail", "slugthrower"), rule("sniper|longblaster|long-gun|targeting", "sniper"),
    rule("e-web|repeat|rotary|quad|array", "repeater"), rule("cannon", "turret"), rule("heavy.*pistol|dt-|deathhammer|adjudicator", "heavy-pistol"), rule("carbine", "carbine")
];
const WEAPON_KINDS = {
    "Lightsabers": ["energy-sword"], "Pistols": ["blaster-pistol"], "Rifles": ["blaster-rifle"], "Heavy Weapons": ["repeater"], "Grenades": ["grenade"], "Mines": ["mine"], "Explosives": ["explosive-charge"],
    "Advanced Melee Weapons": ["vibro-axe"], "Simple Melee Weapons": ["club"], "Simple Ranged Weapons": ["sling"], "Exotic Melee Weapons": ["exotic-blade"], "Exotic Ranged Weapons": ["ion-gun"]
};

const ARMORS = [
    rule("shield", "hand-shield"), rule("helmet", "helmet"), rule("dark armor|revan|orbalisk", "cursed-armor"), rule("crabshell|microbe|vonduun|geonosian", "bio-armor"), rule("flight suit", "flight-suit"),
    rule("space|pressure|vacuum|biohazard|coolth|zero-g", "sealed-suit"), rule("powered|powersuit|matrix", "power-armor"), rule("camo|shadow|stalker|knighthunter|stealth", "camouflage"),
    rule("jedi|cloak", "robes"), rule("leather|vest|fiber|wookiee|half", "light-vest"), rule("trooper|clone|commando|katarn", "squad"), rule("imperial knight|guard|ceremon", "knight"), rule("beskar|mandalorian|neo-crusader", "helmet")
];
const ARMOR_KINDS = {"Light Armor": ["combat-suit", "light-vest"], "Medium Armor": ["medium-plate"], "Heavy Armor": ["heavy-plate"], "Droid Accessories (Droid Armor)": ["armor-plating"]};

/** Gear, droid parts, implants, upgrades and ship systems. */
const GEAR = [
    // Ships
    word("hyperdrive", "hyperspace"), word("navicomputer|automap", "navigate"), word("escape pod|lifeboat|ejection", "shuttle"), word("docking|slave circuit|coupling|socket", "docking"), word("hangar", "space-station"),
    word("cargo|smuggler|compartment|storage", "cargo"), word("holding cells|interrogation", "prison-break"), word("jam|(\\w+ )*(countermeasure|jammer)|interference|(\\w+ )?scrambl|(\\w+ )?decoy|chaff|com jam|silence|white-noise", "jamming"),
    word("(proton |shieldbuster )?torpedo", "torpedo"), word("missile|bomb, rack|ordnance|grenade launcher|discord", "missiles"), word("mine\\b|mine launcher", "mine"), word("ion (cannon|pulse|bomb)", "ion-cannon"), word("tractor|gravity (well|mine)|grappler", "gravity-high"),
    word("laser cannon|turbolaser|beam cannon", "laser-cannon"), word("cannon|flak|point-defense|autoblaster|harpoon|gun\\b|weapon, |fire-linked", "turret"),
    word("ion shield", "energy-shield"), word("starship shields|shields|shield (generator|expansion)|deflector", "shield-generator"), word("starship armor|bulkhead|keel|bracing|plating", "armor-plating"),
    word("(\\w+ )?sensor|\\w*scanner|\\w*detector|medisensor|rangefinder|sonar|probe|bioscan", "sensor-dish", "scanner"), word("jets|thruster|sublight|motor", "engine"), word("cloaking|stealth|baffl|cloaked|hush", "cloak"),
    word("quarters|luxury|passenger|seating", "nobility"), word("medical suite|cryogenic", "healing-tank"),
    // Force and dark side
    word("holocron", "holocron"), word("sith|talisman|amulet|fell star|dark side", "dark-relic"), word("force cage|energy cage|shield cage|laser panel", "laser-grid"),
    // Medicine
    word("bacta tank|cloning tank|serum", "healing-tank"), word("medpac|medical (kit|bundle)|field kit", "medpac"), word("surgery|gene ", "surgery"), word("antidote|antitox|hypo|stimulant|anti-rad|poison filter|regenerative|metabolic", "syringe"),
    word("brain|memory (implant|pump)|neural|nerve|amygdala|flash (memory|training)|cardio|hypnogazer|mental|enhanced intelligence", "intellect"),
    // Everyday things
    word("\\w*comlink|wrist comm|vox-box|transceiver|villip|transponder|caller|panic|hands-free|signal", "comlink"), word("beacon|flare|tagger|locator|siren", "beacon"), word("translat|vocal|vocabul|tizowyrm|voice", "translator"),
    word("datacard|mem-stik|code cylinder|memory|id dodge", "memory-chip"), word("datapad|computer(?! interface)|recording|screen|reader|viewer|diagnos", "datapad"), word("\\w*holo", "holoprojector"), word("credit", "credit-chips"),
    word("fusion lantern|glow rod|lamp|lantern|flashlight|light\\b|searchlight", "lamp"), word("electrobinocular|lens|eye\\b|vision|visor|sight|scope|multispectrum", "scope"), word("spike", "claw"), word("spy|bug|cam\\b|surveil", "camera"), word("aural|audio|hearing|sound|noise|silence|decibel", "hearing"),
    word("computer spike", "slicer"), word("lock|security|key|slicer|access|mag seal", "keycard"), word("binder|restrain|cuff|man trap", "restraints"), word("cutter|torch|cutting|fusion|plasma|welder|beam drill|fire rod", "fusion-cutter"),
    word("\\w*tool|kit\\b|sharpener|probe|lab\\b|workshop|repair|instrument|multifunction", "toolkit"), word("power (pack|generator|recharger|source)|generator|recharge|converter|auxiliary", "generator"), word("energy cell|battery|cell\\b|pulse|overload|ion charger", "battery-pack"),
    word("jet pack|jump pack|rocket pack|propulsion|rocket arm", "jetpack"), word("repulsor|hover|boots|skates|jump servo", "speed-boot"), word("breath|snorkel|mask|oxygen|vacuum|environmental|filter", "breath-mask"), word("space ?suit|shipsuit|hazard suit|envirosuit|depth suit|flight suit|sealing|waterproof|aquatic|amphib", "space-suit"),
    word("ration|food|field food|snack", "rations"), word("tent|shelter|plastent|netting", "tent"), word("cloak|clothing|poncho|greaves|bracers", "clothing"), word("climb|syntherope|cable|chain|rope|cord|harness|grapple", "rope-kit", "grapple-hook"), word("saddle", "rider"),
    word("gas|canister|extinguish|fire paste|hose|fuel|oil", "canister"), word("backpack|chest|pouch|holster|concealed", "backpack"), word("belt|bandolier|package|integrated", "gadget-belt"), word("ammo|magazine|recycler|capacity", "ammo"),
    // Droids
    word("processor|computer|circuit|core|droidif|personality|recognition", "processor"), word("walking|legs|feet|gyro", "robot-legs"), word("wheel|track|burrower|stationary", "wheels"), word("flying|underwater|jump", "thruster"), word("claw|hand|appendage|limb|mount|dexterity", "manipulator"),
    word("self-destruct|bomb", "sabotage"), word("taser|electric|shock|stun", "electricity"), word("hardened|station|bolt|remote", "repair-robot"),
    // Upgrades
    word("barrel|silencer|suppressor|bipod|tripod|stock|trigger|bayonet|beam splitter|projector|fire\\b|range|accuracy|damage", "barrel"), word("grip|hilt|electrum|handle|blade|casing", "sword-pommel"),
    word("reinforc|armor|durab|mastercraft|bonding|natural|skeletal|mesh|protect|fortify|neutronium", "reinforced"), word("strength|exoskeleton|power", "power-armor"), word("speed|agile|mobile", "speed-boot"), word("weapon|vile|jagged", "cursed-blade"),
    word("cybernetic prosthe|prosthe|replacement|body|cybernetic", "cyber-arm"), word("bio", "bio-graft")
];
const GEAR_KINDS = {
    "Communications Devices": ["comlink"], "Computers and Storage Devices": ["datapad"], "Detection and Surveillance Devices": ["scanner"], "Medical Gear": ["medpac"], "Life Support": ["breath-mask"],
    "Survival Gear": ["backpack"], "Tools": ["toolkit"], "Sith Artifacts": ["dark-relic"], "Weapon and Armor Accessories": ["gadget-belt"], "Droid Accessories (Hardened Systems)": ["armor-plating"],
    "Droid Accessories (Shield Generator Systems)": ["shield-generator"], "Droid Accessories (Translator Units)": ["translator"], "Armor Upgrade, Equipment Upgrade": ["gadget-belt"],
    "Lightsaber Crystals": ["crystal-blue", "crystal-green", "crystal-red", "focus-crystal"], "Lightsaber Modifications": ["sword-pommel"], "Armor Upgrade": ["reinforced"], "Weapon Upgrade": ["barrel"], "Universal Upgrade": ["gadget-belt"],
    "Starship Accessories": ["cargo"], "Weapon Systems": ["turret"], "Defense Systems": ["shield-generator"], "Movement Systems": ["engine"], "Ammunition": ["torpedo"],
    "Processor Systems": ["processor"], "Appendages": ["manipulator"], "Locomotion Systems": ["robot-legs"], "Droid Accessories (Communications Systems)": ["comlink"], "Droid Accessories (Sensor Systems)": ["robot-eye"],
    "Droid Accessories (Miscellaneous Systems)": ["repair-robot"], "Droid Accessories (Droid Stations)": ["repair-robot"], "Advanced Cybernetics": ["spine-implant", "cyber-eye"], "Implants": ["spine-implant"], "Bio-Implants": ["bio-graft"], "Cybernetic Devices": ["cyber-arm"]
};

const HAZARDS = [
    rule("virus|disease|plague|fever|chills|syndrome|rot\\b|sickness|vongspawn|tainted|nano|leech|obah|trauger", "disease"), rule("nerve|poison|toxin|drug|kryotin|falsin|trihexalon|essence|root|bundar|venom|blue harvest|avka", "poisoned"),
    rule("acid|corros", "acid"), rule("gas|dioxis|atmosphere|stagnant|smoke|fog", "poison-gas"), rule("fire|fuel|heat", "fire"), rule("lava", "lava"), rule("electri|conduit|overload", "electricity"),
    rule("blizzard|\\bice\\b|\\bicy|arctic|freez|frozen|cold", "blizzard"), rule("vacuum|decompress|depressur|floating|null", "vacuum"), rule("black hole|nebula|solar wind", "hyperspace"), rule("asteroid|meteor|micromet|purrgil", "destruction"), rule("minefield|orbital|\\bmine", "mine"),
    rule("sinkhole|sarlacc", "quicksand"), rule("quicksand|mud|loose sand", "quicksand"), rule("cave-in|slide|avalanche|rock|pillar", "cave-in"), rule("flood|river|rapids|water|undertow|waves|whirlpool|sea ", "drowning"), rule("rain|storm|devil", "storm"),
    rule("fung|mushroom|spore|moss", "spores"), rule("plant|vine|thorn|spiner|branch", "plant-surge"), rule("insect|swarm", "hive-mind"), rule("stampede|crowd|traffic", "charge"), rule("turret", "turret"), rule("explosive", "sabotage"),
    rule("trap|fence", "snare"), rule("door|compactor|assembly|malfunction", "cover-full"), rule("scroll|tome", "curse"), rule("cliff|fall|pit|chasm", "falling"), rule(".", "pit-trap")
];

const SPECIES = [
    rule("^human$|near-human|lorrdian|firrerr|khommite|vahla|sephi|sanyass|stennes|kerestian|vultan|meerian|iotran|altiri|anarrian", "species-human"), rule("clone", "species-clone"), rule("bothan", "species-bothan"),
    rule("1st-degree|medical droid", "medical-robot"), rule("2nd-degree|astromech|mechanic droid", "repair-robot"), rule("3rd-degree|protocol|service droid|replica", "humanoid-robot"), rule("4th-degree|battle droid|probe droid", "war-robot"), rule("5th-degree|labor droid", "labor-robot"), rule("^shard", "crystal-green"), rule("twi'lek|togruta|^gree$|khil|pa'lowick|yarkora", "alien-tentacle"),
    rule("trandosh|barabel|falleen|ssi-ruu|tiss'shar|sarkan|chistori|saurin|nosaur|lizard|tarasin|arcona|clawdite|cosian|chazrach|baragwin|psadan|sludir|moldwarp|hexaclops|kobok|skrilling|krevaaki|aar'aa|trogodile|sluissi|thissp|hysalr|yinchorri|t'surr|kerkoid|reesarian|gorma|duinuogwuin", "alien-reptile"),
    rule("cathar|trianii|togorian|farghul|zygerrian|catuman|feline|ayrou|tynnan|selonian|gurlanin|terrelian|shani|drall|caamasi|amaran|jenet|ranat|squib|chadra|lepi|kushiban|ryn|ranth|nazren|teek|blarina|lurmen|stereb", "species-bothan", "alien-feline"),
    rule("geonos|verpine|killik|vratix|gand\\b|kubaz|colicoid|bartokk|x'ting|xi char|charon|ruurian|harch|kamarian|melitto|mustafarian|vulptereen|cyclorr|yam'rii|mimph|kudon|assembler", "alien-insect"),
    rule("mon cal|quarren|nautolan|selkath|karkarod|ishi tib|gungan|aqualish|herglic|patrolian|chagrian|melodie|rakata|draethos|ssori|qwohog|sauvax|vurk|feeorin|polis|filordus|octeroid|squid|manta", "alien-aquatic"),
    rule("nediji|stenax|rishii|fosh|s'kytri|omwati|vor\\b|toydar|calibop|quor|talortai|lafrarian|altiri|mrlssi|geroon", "alien-avian"), rule("shistavanen|defel|noghri|vodran|klatoo|strutter|nelvaan|anx|holwuff|nazzar|eirrauc|chironian|em'liy", "alien-canine"),
    rule("gamorr|houk|weequay|whiphid|savrip|dowutin|lasat|vagaari|tunroth|hrakian|trome|gozzo|saheelindeeli|abyssin|lugubraa|esh-kha|barab|nikto|massassi|flesh raider|gorax|phlog|cragmoloid|thakwaash|besalisk|yuzzem|gen'dai|tof\\b|brute|dug\\b|ugnaught|gran\\b", "alien-brute"),
    rule("twi'lek|togruta|kissai|pantoran togr|ithorian|quermian|revwien|celegian|ortolan|pacith|yarkora|elom\\b|bith|cerean|iktotchi", "alien-tentacle", "alien-grey"),
    rule("advozse|koorivar|kessurian|roonan|sunesi|zabrak|devaron|gotal|sith offshoot|dashade|lannik|elomin|dressell|zandor|maelibus|barada", "alien-horned"), rule("frozian|equani|zehethbra|tchuukthai|xamster|temolak|grass trekker|noehon|wookiee|talz|gigoran|yuzzum|snivvian|tulgah|icehead|ice demon|wistie|yeti|yevetha|kowak|whill", "alien-furred"),
    rule("ewok|jawa|sullust|anzellan|kitonak|dulok|chev|titter|patitite|xexto|aleena|gupin|sprite|troll|teedo|bimm|fleebog|devlikk|tintinna", "tiny"), rule("kaminoan|muun|pau'an|givin|umbaran|aing-tii|munn|columi|siniteen|abednedo|h'drachi|nimbanel|adarian|boltrun|h'nemthe|anomid|diathim|utai|qiraash|arkanian", "alien-grey"),
    rule("chiss|pantoran|duros|neimoid|wroonian|nagai|sakiyan|woostoid|omwat|bivall|rodisar", "alien-blue"), rule("blood carver|dathomir|nightbrother|kilmaulsi|mirialan|miraluka|kiffar|zeltron|near-human|balosar|rattatak|echani|hapan|anzati|theelin|umbara|sorcerer|jinda|iotran|taung|yuuzhan|ubese|tapani", "alien-tattooed"),
    rule("pyke|evocii|phindian|krish|kian'thar|jablogian|caarite|rodian|toong|amani|gossam|nuknog|vuvrian|patrol|rybet|swokes|frenk|aki-aki|squamat|gorph", "alien-amphibian"), rule("hutt|t'landa|chevin|vippit|sljee|croke", "crime-lord"), rule("neti|ho'din|felucian|plant|spiner|ergesh|myneyr|coway", "alien-plant"),
    rule("kaleesh|kyuzo|kel dor|skakoan|morseer|tusken|gand|drackmar|ugor|yaka|mandall", "alien-masked"), rule("codru|ardenn|pho ph|harch", "four-arms"), rule(".", "alien-faces")
];

const BACKGROUNDS = [
    rule("tatooine|geonosis|korriban|ryloth|socorro|klatooine|kalee|starkiller|jakku", "world-desert"), rule("hoth|mygeeto|csilla|alzoc|ilum|ajan|adumar", "world-ice"), rule("kamino|manaan|mon cal|dac|naboo", "world-ocean"), rule("mustafar", "world-volcanic"),
    rule("kashyyyk|endor|ithor|yavin|dathomir|onderon|trandosha|rodia|xagobah|felucia|gamorr|dromund", "world-forest"), rule("coruscant|corellia|taris|nar shaddaa|commenor|anaxes|empress|denon|duro|muunil|skako", "world-city"), rule("kuat|fondor|bespin|sullust|ord mantell|charros|ebruchi|utapau|dorin", "world-outpost"),
    rule("origin", "world-farm", "world-city", "world-outpost"), rule("academic", "knowledge"), rule("celebrity", "musician"), rule("criminal", "deceive"), rule("executive", "wealth"), rule("labor|labour", "occupation"), rule("law", "bounty"), rule("medical", "medicine"), rule("military", "medal"),
    rule("pilot", "ace"), rule("politic", "diplomat"), rule("technology", "mechanic"), rule("bankrupt", "credit-chips"), rule("conspiracy", "spy"), rule("crippled", "injured"), rule("disgraced", "treachery"), rule("enslaved", "restraints"), rule("exiled", "exile"), rule("imprisoned", "prison-break"),
    rule("marooned", "survival"), rule("orphaned", "kin"), rule("scarred", "claw"), rule("widowed", "devotion"), rule(".", "event")
];

const AFFILIATIONS = [
    rule("jedi|ordu|jensaarai|imperial knight|iron knight", "temple", "blade-guard"), rule("sith|krath|dark side|inquisit|ren\\b|gora|blackguard|twilight|believer", "dark-side"), rule("tyia|matukai|fallan|monk|sage|priest|current|zeison|luka|korunn|shaper|adept|shasa|kro var|tund|ossus|vahl|keetael|jal shey", "unity", "focus-crystal"),
    rule("witch", "witch"), rule("shaman", "shaman"), rule("corp|industr|authority|union|syndicate combine|craft|taggeco|mining|guild of|commerce|merchant|consortium|epsis|systino", "merchant", "engineer"),
    rule("squadron|navy|fleet", "starfighter", "capital-ship"), rule("army|militia|commando|guard|military|rifle|trooper|rocket|watch", "squad", "banner"), rule("intelligence|spynet", "spy"), rule("pirate|revenant|chain|vipers|smuggl|gang|crew|ring\\b|nihil", "pirate"), rule("hutt|sun\\b|dawn|crime|syndicate|kajid|clan", "wealth", "intimidate"),
    rule("bounty|hunter|assassin|genohar|crimson nova|mecrosa", "bounty", "assassin"), rule("slaver", "restraints"), rule("resistance|rebel|alliance|freedom|sons", "banner", "rally"), rule("empire|imperium|order|ascendancy|dominion|kingdom|hordes", "faction", "command"), rule("republic|senate|galact|house|noble|organa", "nobility", "diplomat"),
    rule("mandalor|protectors", "helmet"), rule("ranger|explor", "explorer"), rule("agri", "world-farm"), rule("med", "medicine"), rule("edu", "knowledge"), rule("zoolog|beast", "tamer"), rule("vong|killik|hive", "hive-mind"), rule("droid", "humanoid-robot"), rule("vehicle", "landspeeder"), rule(".", "faction", "banner", "medal", "teamwork")
];

const BEASTS = [rule("shock", "electricity"), rule("icy", "cryokinesis"), rule("sting|poison", "dart"), rule("ink|cloud", "shadow-fog"), rule("undertow|aquatic", "swim"), rule("pounce|trip|constrict", "grapple"), rule("sense|scent", "scent"), rule("airborne|aerobat|diving", "raptor"), rule("skin|plate|spiked|exoskel", "scales"),
    rule("fur|hair", "alien-furred"), rule("desert", "world-desert"), rule("arctic", "world-ice"), rule("space", "world-outpost"), rule("rumble", "cave-in"), rule("devour", "fangs"), rule("slam", "fist"), rule("pack", "alien-canine"), rule("limited vision|poor vision", "blinded")];

const TEMPLATES = [rule("droid", "repair-robot"), rule("living vehicle|vong", "bio-armor"), rule("vehicle", "landspeeder"), rule("sith|dark|massassi|krath", "cursed-armor"), rule("armor", "reinforced", "medium-plate"), rule("weapon", "barrel", "vibro-axe", "sword-pommel"), rule("cannon|point-defense|autoblaster", "turret"), rule(".", "template-seal")];

const REGIMENS = [rule("cadence", "blade-whirl"), rule("spar|fight", "blade-duel"), rule("oxygen", "canister"), rule("quiet", "meditation"), rule("remote", "camera"), rule("eyes", "watching"), rule("telekin", "move-object"), rule("awaken", "discovery"), rule(".", "training")];
const SECRETS = [rule("distant|remote|extend", "projection"), rule("pure", "force-light"), rule("corrupt", "corruption"), rule("quick", "force-speed"), rule("shaped|enlarged", "creation"), rule("debilit", "weakened"), rule("multi|linked", "hive-mind"), rule("devast", "destruction"), rule("holocron", "holocron"), rule("mentor", "teacher"), rule(".", "unity")];

/** Vehicles, also used for the kinds of vehicle. */
export const VEHICLES = [
    rule("escape pod|drop pod", "shuttle"), rule("station|platform|command center|golan|base\\b", "space-station"), rule("turret|battery|defender$|artillery|launcher|cannon", "turret"), rule("submers|sub\\b|bongo|aquatic", "submersible"),
    rule("\\bat-|walker|crab|spider|strider|a-?6 jugg|homing", "walker"), rule("tank|assault vehicle|roller|juggernaut|aat|mtt|armored vehicle|driller|digger|boring|crawler|heavy tank|hailfire", "tank"), rule("speeder bike|swoop|bike|stap|airhook|pod ?racer|74-z|kybuck", "speeder-bike"),
    rule("airspeeder|skiff|cloud car|wind|snowspeeder|airbus|t-47|patrol speeder|laat|gunship|dropship|barge", "airspeeder"), rule("speeder|groundcar|truck|sled|landspeeder|loading", "landspeeder"), rule("bomber|y-wing", "bomber"),
    rule("star destroyer|dreadn|cruiser|frigate|corvette|destroyer|carrier|battle|warship|command vessel|dreadnaught|star defender|runner|enforce|lucrehulk|mothership|flagship", "capital-ship"), rule("shuttle|yacht|courier|landing craft|sloop|caravel", "shuttle"),
    rule("fighter|interceptor|wing|tie |defender|z-95|starfighter|hunter|striker|aggressor|dartship|starchaser|headhunter|n-1|delta-|vulture|scout ship|recon", "starfighter"), rule("transport|freighter|hauler|tender|yt-|yv-|the |falcon|star\\b|light|medium|wayfarer|cargo", "freighter"), rule("custom", "engineer"), rule(".", "freighter")
];

/** The same number for the same name, every time. */
function numberFrom(name) {
    let number = 0;
    for (const letter of name) number = (number * 31 + letter.codePointAt(0)) >>> 0;
    return number;
}

const oneOf = (icons, name) => icons[numberFrom(name) % icons.length];

function byRule(rules, text, name) {
    const found = rules.find(([pattern]) => pattern.test(text));
    return found && oneOf(found[1], name);
}

/** Replacements for names in the lists above that have no picture of their own. */
const SAME_AS = {"cursed-blade": "curse", "sith-command": "sith-lord", "scoundrel": "smuggle"};

/**
 * @param {string} type the item's type
 * @param {string} name the item's name
 * @param {object} [system] subtype, talentTree and changes are read
 * @return {string|undefined} the name of an icon in icon/painted
 */
export function iconFor(type, name = "", system = {}) {
    const kind = system?.subtype ?? "";
    name = name.replace(/\s*\([^)]*(Talent Tree|Droid Accessory|Armor Upgrade|Feat|Homebrew)\)/i, ""); // not what the thing itself does
    const pick = () => {
        switch (type) {
            case "feat": return byRule(FEATS.slice(0, 9), name, name) ?? byRule(ABILITIES, name, name) ?? byRule(FEATS, name, name) ?? "training";
            case "talent": return byRule(ABILITIES, name, name) ?? byRule(TREES, system?.talentTree ?? "", name) ?? "star-default";
            case "trait": return byRule(TRAITS.slice(0, 4), name, name) ?? byRule(ABILITIES, name, name) ?? byRule(SPECIES.slice(0, -1), name, name) ?? byRule(TRAITS, name, name) ?? "kin";
            case "forcePower": return isStarshipManeuver(system) ? byRule(MANEUVERS, name, name) : POWERS[name] ?? byRule(ABILITIES, name, name) ?? "unity";
            case "forceTechnique": {
                const power = name.replace(/^(Improved|Extended|Advanced) /, "");
                return POWERS[power] ?? byRule(ABILITIES, name, name) ?? "unity";
            }
            case "forceSecret": return byRule(SECRETS, name, name);
            case "forceRegimen": return byRule(REGIMENS, name, name);
            case "weapon": return kind === "Lightsabers" || WEAPON_KINDS[kind] ? byRule(WEAPONS, name, name) ?? oneOf(WEAPON_KINDS[kind], name) : byRule(WEAPONS, name, name);
            case "armor": return kind.startsWith("Droid") ? "armor-plating" : byRule(ARMORS, name, name) ?? (ARMOR_KINDS[kind] && oneOf(ARMOR_KINDS[kind], name));
            case "upgrade":
                if (kind === "Lightsaber Crystals") return oneOf(GEAR_KINDS[kind], name); // falls through
            case "equipment": case "droid system": case "vehicleSystem": case "implant":
                if (kind === "Equipment") return byRule(HAZARDS.slice(0, -1), name, name) ?? byRule(GEAR, name, name) ?? "knowledge"; // pages of rules
                return byRule(GEAR, name, name) ?? (GEAR_KINDS[kind] && oneOf(GEAR_KINDS[kind], name)) ?? (type === "equipment" ? "knowledge" : "gadget-belt");
            case "hazard": return byRule(HAZARDS, name, name);
            case "language": return "language";
            case "species": return byRule(SPECIES, name, name);
            case "background": return byRule(BACKGROUNDS, name, name);
            case "affiliation": return byRule(AFFILIATIONS, name, name);
            case "template": return byRule(TEMPLATES, name, name);
            case "vehicleBaseType": return byRule(VEHICLES, name, name);
            case "beastAttack": case "beastQuality": case "beastSense": case "beastType": return byRule(BEASTS, name, name) ?? byRule(ABILITIES, name, name) ?? "horned-beast";
        }
    };
    const icon = pick();
    return SAME_AS[icon] ?? icon;
}

/** Starship maneuvers are stored as Force powers too, but are rolled with Pilot or as an attack. */
export function isStarshipManeuver(system) {
    return Object.values(system?.changes ?? {}).some(change => change?.key === "rollType" && ["Pilot", "attack"].includes(change.value));
}

export function vehicleIcon(name = "") {
    return byRule(VEHICLES, name, name);
}

/** Every icon the lists above can give, for the tests. */
export function allRuleIcons() {
    const lists = [ABILITIES, FEATS, TRAITS, TREES, MANEUVERS, WEAPONS, ARMORS, GEAR, HAZARDS, SPECIES, BACKGROUNDS, AFFILIATIONS, BEASTS, TEMPLATES, REGIMENS, SECRETS, VEHICLES].flat().flatMap(([, icons]) => icons);
    const kinds = [WEAPON_KINDS, ARMOR_KINDS, GEAR_KINDS].flatMap(Object.values).flat();
    return [...new Set([...lists, ...kinds, ...Object.values(POWERS)].map(icon => SAME_AS[icon] ?? icon))];
}
