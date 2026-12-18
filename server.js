/**
 * ============================================================================
 * MULTI-GAME ARCADE + WEBSOCKET MULTIPLAYER SERVER (server.js)
 * ============================================================================
 * Supports:
 *   • Crazy Cattle 3D Multiplayer Rooms
 *   • Gartic Phone Multiplayer Rooms (gp_* events)
 *   • Gartic.io Multiplayer Rooms (gio_* events)
 *   • Tabletop Arcade Multiplayer Rooms (ta_* events)
 *   • Word Bomb Multiplayer Rooms (wb_* events)
 *   • Automatic HTTP routing for all 22 games in /games/
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = process.env.PORT || 3000;
const MAX_ROOM_SIZE = 12;

function resolveHtmlFile(candidates) {
    for (const relPath of candidates) {
        const fullPath = path.join(__dirname, relPath);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            return fullPath;
        }
    }
    return null;
}

// ============================================================================
// 1. MULTI-ROUTE HTTP SERVER
// ============================================================================
const server = http.createServer((req, res) => {
    try {
        const rawUrl = (req.url || '/').split('?')[0];
        let decodedUrl = rawUrl;
        try {
            decodedUrl = decodeURIComponent(rawUrl);
        } catch (_err) {
            res.writeHead(400, { 'Content-Type': 'text/plain' });
            res.end('Bad Request');
            return;
        }
        const cleanRoute = decodedUrl.replace(/\/+$/, '') || '/';

        if (cleanRoute === '/favicon.ico') {
            res.writeHead(204);
            res.end();
            return;
        }

        if (cleanRoute === '/health') {
            const totalActive = rooms.size + gpRooms.size + gioRooms.size + taRooms.size + wbRooms.size;
            res.writeHead(200, {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                'Access-Control-Allow-Origin': '*'
            });
            res.end(JSON.stringify({
                status: 'ok',
                activeRooms: totalActive,
                rooms: {
                    crazyCattle: rooms.size,
                    garticPhone: gpRooms.size,
                    garticIo: gioRooms.size,
                    tabletop: taRooms.size,
                    wordBomb: wbRooms.size
                }
            }));
            return;
        }

        let targetFile = null;

        if (cleanRoute === '/' || cleanRoute === '/index.html') {
            targetFile = resolveHtmlFile([
                path.join('games', 'index.html'),
                'index.html'
            ]);
        } else if (cleanRoute === '/crazy-cattle') {
            targetFile = resolveHtmlFile([
                path.join('games', 'crazy-cattle.html'),
                'crazy-cattle.html',
                'Crazy Cattle v2.5 - Ranked.html'
            ]);
        } else if (cleanRoute === '/aethelgard') {
            targetFile = resolveHtmlFile([
                path.join('games', 'aethelgard.html'),
                path.join('games', 'aethelgard_wave_survival_rpg_2.html'),
                'aethelgard.html'
            ]);
        } else if (cleanRoute === '/aether-core' || cleanRoute === '/game-3') {
            targetFile = resolveHtmlFile([
                path.join('games', 'aether-core.html'),
                path.join('games', 'aether_core_futuristic_incremental_simulation_3.html'),
                'aether-core.html'
            ]);
        } else if (cleanRoute === '/gartic-phone') {
            targetFile = resolveHtmlFile([
                path.join('games', 'gartic-phone.html'),
                path.join('games', 'gartic_phone_multiplayer.html'),
                'gartic-phone.html',
                'gartic_phone_multiplayer.html'
            ]);
        } else if (cleanRoute === '/gartic-io' || cleanRoute === '/gartic.io') {
            targetFile = resolveHtmlFile([
                path.join('games', 'gartic-io.html'),
                path.join('games', 'gartic_io_multiplayer.html'),
                'gartic-io.html',
                'gartic_io_multiplayer.html'
            ]);
        } else if (cleanRoute === '/tabletop' || cleanRoute === '/tabletop-arcade') {
            targetFile = resolveHtmlFile([
                path.join('games', 'tabletop.html'),
                path.join('games', 'tabletop-arcade.html'),
                'tabletop.html',
                'tabletop-arcade.html'
            ]);
        } else if (cleanRoute === '/word-bomb' || cleanRoute === '/wordbomb') {
            targetFile = resolveHtmlFile([
                path.join('games', 'word-bomb.html'),
                path.join('games', 'word_bomb.html'),
                path.join('games', 'word_bomb_pasture_pixel.html'),
                path.join('games', 'word_bomb_pasture_pixel_2.html'),
                'word-bomb.html',
                'word_bomb.html',
                'word_bomb_pasture_pixel.html',
                'word_bomb_pasture_pixel_2.html'
            ]);
        } else {
            // Allow letters, numbers, underscores, hyphens, and single dots (e.g., agar.io)
            const slug = cleanRoute.replace(/^\//, '').replace(/[^a-zA-Z0-9_.-]/g, '');
            if (slug && !slug.includes('..')) {
                const fileName = slug.endsWith('.html') ? slug : `${slug}.html`;
                const hyphenName = fileName.replace(/\./g, '-').replace(/-html$/, '.html');
                targetFile = resolveHtmlFile([
                    path.join('games', fileName),
                    path.join('games', hyphenName),
                    fileName,
                    hyphenName
                ]);
            }
        }

        if (targetFile) {
            const html = fs.readFileSync(targetFile, 'utf8');
            res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-cache'
            });
            res.end(html);
            return;
        }

        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`
            <body style="font-family:sans-serif;background:#121512;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;">
                <div>
                    <h1 style="color:#fbbf24;">404 — Game Not Found</h1>
                    <p style="color:#d6d3d1;">Place your HTML game file inside the <code>games/</code> folder and refresh!</p>
                    <a href="/" style="display:inline-block;margin-top:12px;padding:10px 20px;background:#f59e0b;color:#000;font-weight:bold;border-radius:12px;text-decoration:none;">← Back to Arcade Hub</a>
                </div>
            </body>
        `);
    } catch (err) {
        console.error('HTTP Server Error:', err);
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal Server Error');
    }
});

// ============================================================================
// 2. SHARED WEBSOCKET UTILITIES
// ============================================================================
// Cap payload size at 5 MB to protect free-tier server RAM while supporting base64 drawings
const wss = new WebSocketServer({ server, maxPayload: 5 * 1024 * 1024 });
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_GIO_STROKES = 4000;
const TA_ROOM_TTL_MS = 2 * 60 * 60 * 1000;

wss.on('error', (err) => {
    console.error('WebSocketServer Error:', err.message);
});

function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function safeNum(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
}

function cloneValue(val) {
    if (Array.isArray(val)) return val.map(cloneValue);
    if (isPlainObject(val)) {
        const out = {};
        for (const [k, v] of Object.entries(val)) {
            if (FORBIDDEN_KEYS.has(k)) continue;
            out[k] = cloneValue(v);
        }
        return out;
    }
    return val;
}

function safeAssign(target, patch, lockedKeys = []) {
    if (!isPlainObject(target) || !isPlainObject(patch)) return;
    const locked = new Set(lockedKeys);
    for (const [k, v] of Object.entries(patch)) {
        if (FORBIDDEN_KEYS.has(k) || locked.has(k)) continue;
        target[k] = v;
    }
}

function setNestedPath(obj, pathStr, value) {
    const parts = pathStr.split('.');
    if (parts.length === 0 || parts.some(p => !p || FORBIDDEN_KEYS.has(p))) return;
    let curr = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const key = parts[i];
        if (!isPlainObject(curr[key])) {
            curr[key] = {};
        }
        curr = curr[key];
    }
    curr[parts[parts.length - 1]] = value;
}

// Safely merges full, partial, and dot-notation patches for Tabletop Arcade rooms
function applySafeTaPatch(currentRoom, patch, senderPlayerId) {
    const next = cloneValue(currentRoom);
    const isStaleFullPatch =
        typeof patch.version === 'number' &&
        typeof currentRoom.version === 'number' &&
        patch.version < currentRoom.version;

    for (const [key, val] of Object.entries(patch)) {
        if (FORBIDDEN_KEYS.has(key) || key === 'code' || key === 'hostId' || key === 'version' || key === 'updatedAt') {
            continue;
        }
        if (key === 'deleted' && val === true && senderPlayerId !== currentRoom.hostId) {
            continue;
        }
        if (key.includes('.')) {
            setNestedPath(next, key, cloneValue(val));
        } else if (key === 'players' && isPlainObject(val)) {
            if (!isPlainObject(next.players)) next.players = {};
            for (const [slotKey, slotVal] of Object.entries(val)) {
                if (FORBIDDEN_KEYS.has(slotKey)) continue;
                // Prevent a stale host payload from wiping out a guest who just joined
                if (slotKey === 'p2' && slotVal === null && isStaleFullPatch && currentRoom.guestId) {
                    continue;
                }
                next.players[slotKey] = cloneValue(slotVal);
            }
        } else if (key === 'guestId' && val === null && isStaleFullPatch && currentRoom.guestId) {
            continue;
        } else {
            next[key] = cloneValue(val);
        }
    }

    if (!isPlainObject(next.players)) next.players = {};
    next.code = currentRoom.code;
    next.hostId = currentRoom.hostId;
    next.version = (Number.isFinite(currentRoom.version) ? currentRoom.version : 0) + 1;
    next.updatedAt = Date.now();
    return next;
}

function generateRoomCode(existingMap, length = 4) {
    for (let attempt = 0; attempt < 60; attempt++) {
        let code = '';
        for (let i = 0; i < length; i++) {
            code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
        }
        if (!existingMap.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, length);
}

// Slice by Unicode code points so multi-byte emojis/avatars are never cut in half
function sanitizeString(val, fallback, maxLen = 18) {
    if (typeof val !== 'string') return fallback;
    const cleaned = val.replace(/[<>]/g, '').trim();
    if (!cleaned) return fallback;
    return Array.from(cleaned).slice(0, maxLen).join('');
}

function addToBoundedSet(set, value, maxSize) {
    if (set.has(value)) return;
    if (set.size >= maxSize) {
        const oldest = set.values().next().value;
        set.delete(oldest);
    }
    set.add(value);
}

function sendJson(ws, payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        try {
            ws.send(JSON.stringify(payload));
        } catch (err) {
            console.warn('WebSocket send error:', err.message);
        }
    }
}

function broadcastToMapMembers(membersMap, payload, excludeClientId = null) {
    if (!membersMap) return;
    let raw;
    try {
        raw = JSON.stringify(payload);
    } catch (err) {
        console.warn('Broadcast serialize error:', err.message);
        return;
    }
    for (const [id, member] of membersMap.entries()) {
        if (excludeClientId && id === excludeClientId) continue;
        if (member.ws && member.ws.readyState === WebSocket.OPEN) {
            try {
                member.ws.send(raw);
            } catch (err) {
                console.warn(`Broadcast error to ${id}:`, err.message);
            }
        }
    }
}

// ============================================================================
// 3. CRAZY CATTLE 3D ROOMS
// ============================================================================
const rooms = new Map();

function serializeRoster(room) {
    const list = [];
    for (const [id, m] of room.members.entries()) {
        list.push({
            id,
            name: m.name,
            breed: m.breed,
            skinStyle: m.skinStyle,
            hatId: m.hatId,
            isHost: id === room.hostId
        });
    }
    return list;
}

function broadcastLobbyState(room) {
    if (!room) return;
    broadcastToMapMembers(room.members, {
        type: 'lobby_state',
        code: room.code,
        hostId: room.hostId,
        biome: room.biome,
        inMatch: room.inMatch,
        players: serializeRoster(room)
    });
}

function removeClientFromRoom(client) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;

    room.members.delete(client.id);
    if (room.members.size === 0) {
        rooms.delete(room.code);
        return;
    }
    if (room.hostId === client.id) {
        room.hostId = room.members.keys().next().value;
    }
    broadcastToMapMembers(room.members, {
        type: 'player_left',
        id: client.id,
        newHostId: room.hostId
    });
    broadcastLobbyState(room);
}

// ============================================================================
// 4. GARTIC PHONE MULTIPLAYER ROOMS (gp_* protocol)
// ============================================================================
const gpRooms = new Map();

function broadcastGpState(room) {
    if (!room) return;
    broadcastToMapMembers(room.members, {
        type: 'gp_state',
        room: room.state,
        entries: room.entries
    });
}

function removeClientFromGpRoom(client) {
    if (!client.gpRoomCode) return;
    const room = gpRooms.get(client.gpRoomCode);
    client.gpRoomCode = null;
    if (!room) return;

    room.members.delete(client.id);
    const st = room.state;
    if (!isPlainObject(st.players)) st.players = {};
    if (!Array.isArray(st.playerOrder)) st.playerOrder = [];

    if (st.players[client.id]) {
        delete st.players[client.id];
    }
    st.playerOrder = st.playerOrder.filter(uid => uid !== client.id);

    let remainingHumans = st.playerOrder.filter(uid => st.players[uid] && !st.players[uid].isBot);
    // Fallback in case playerOrder ever fell out of sync with players
    if (remainingHumans.length === 0) {
        remainingHumans = Object.keys(st.players).filter(uid => st.players[uid] && !st.players[uid].isBot);
        if (remainingHumans.length > 0) {
            for (const uid of remainingHumans) {
                if (!st.playerOrder.includes(uid)) st.playerOrder.push(uid);
            }
        }
    }
    if (remainingHumans.length === 0) {
        gpRooms.delete(room.code);
        return;
    }
    if (!remainingHumans.includes(st.hostId)) {
        st.hostId = remainingHumans[0];
    }
    broadcastGpState(room);
}

// ============================================================================
// 5. GARTIC.IO MULTIPLAYER ROOMS (gio_* protocol)
// ============================================================================
const gioRooms = new Map();

function broadcastGioState(room) {
    if (!room) return;
    broadcastToMapMembers(room.members, {
        type: 'gio_state',
        room: room.state
    });
}

function removeClientFromGioRoom(client) {
    if (!client.gioRoomCode) return;
    const room = gioRooms.get(client.gioRoomCode);
    client.gioRoomCode = null;
    if (!room) return;

    room.members.delete(client.id);
    const st = room.state;
    if (!isPlainObject(st.players)) st.players = {};
    const leavingName = st.players[client.id]?.name || 'Player';
    if (st.players[client.id]) {
        delete st.players[client.id];
    }

    const remainingHumans = Object.keys(st.players).filter(uid => st.players[uid] && !st.players[uid].isBot);
    if (remainingHumans.length === 0) {
        gioRooms.delete(room.code);
        return;
    }
    if (!remainingHumans.includes(st.hostId)) {
        st.hostId = remainingHumans[0];
    }
    broadcastToMapMembers(room.members, {
        type: 'gio_chat',
        msg: { sender: 'System', text: `${leavingName} left the room.`, kind: 'system', ts: Date.now() }
    });
    broadcastGioState(room);
}

// ============================================================================
// 5B. TABLETOP ARCADE MULTIPLAYER ROOMS (ta_* protocol)
// ============================================================================
const taRooms = new Map(); // code -> { code, room, members: Map<clientId, { ws, playerId }> }

function broadcastTaState(entry) {
    if (!entry) return;
    broadcastToMapMembers(entry.members, {
        type: 'ta_room_state',
        room: entry.room
    });
}

function detachClientFromTaRoom(client) {
    if (!client.taRoomCode) return;
    const entry = taRooms.get(client.taRoomCode);
    client.taRoomCode = null;
    if (!entry) return;
    entry.members.delete(client.id);
    if (entry.members.size === 0 && entry.room?.deleted) {
        taRooms.delete(entry.code);
    }
}

// ============================================================================
// 5C. WORD BOMB MULTIPLAYER ROOMS (wb_* protocol)
// ============================================================================
const wbRooms = new Map();
const WB_BONUS_ALPHABET = 'ABCDEFGHIJKLMNOPRSTUVY';
const WB_DISCONNECT_GRACE_MS = 25000;
const WB_DICT_TIMEOUT_MS = 2200;
const WB_MAX_EXT_CHECKS_PER_TURN = 5;
const WB_MAX_CACHE_SIZE = 25000;
const WB_BOT_ROSTER = [
    { name: 'FuseBot', avatar: '🤖' },
    { name: 'Sparky', avatar: '⚡' },
    { name: 'Typo', avatar: '🦊' },
    { name: 'Vocab', avatar: '🦉' },
    { name: 'Blaze', avatar: '🔥' },
    { name: 'Byte', avatar: '👾' },
    { name: 'Clover', avatar: '🐸' },
    { name: 'Nova', avatar: '🚀' },
    { name: 'Pixel', avatar: '🐱' },
    { name: 'Mittens', avatar: '🐼' },
    { name: 'Daisy', avatar: '🐮' }
];

// Built-in English word bank matching the Word Bomb client
const WB_RAW_WORDS = `
about above abroad absorb accent accept access accord account across action active actual adapt adjust admire admit adopt adult advance advent advice advise affair affect afford afraid after again against agency agenda agent agree ahead alarm album alert alien align alike alive allow almost alone along already also alter always amaze amber amend among amount amuse anchor ancient angel anger angle angry animal ankle annoy annual answer anthem anyone anyway apart appeal appear apple apply april arcade archer arctic arena argue arise armor around arrange arrest arrival arrive arrow artist ascend aside asleep aspect assert assess assign assist assume assure attach attack attain attend attic attract audio audit august author auto autumn avatar avenue avoid awake award aware away awesome
baby back bacon badge baffle bag bagel baker balance balcony ball ballet balloon bamboo banana band bandit banjo bank banner bar bargain bark barn barrel barrier base baseball basic basin basis basket batch bath battery battle beach beacon beam bean bear beard beast beat beauty became become bed bedroom beef before begin behalf behave behind being belief believe bell belly belong below belt bench bend beneath berry beside best better between beyond bicycle bid big bike bill billion bind biology birch bird birth biscuit bishop bit bite bitter black blade blame blank blanket blast blaze bleak blend bless blind blink bliss block bloom blossom blow blue bluff blunt blur blush board boast boat body boil bold bolt bomb bond bone bonus book boom boost boot border bore born borrow boss both bother bottle bottom bounce bound bounty bow bowl box brace bracket brain brake branch brand brass brave bread break breath breathe breeze brick bride bridge brief bright bring brisk broad bronze brook broom brother brown brush bubble bucket buckle budget buffalo buffet bug build bulb bulk bull bullet bump bunch bundle bunker bunny burden burger burn burst bury bus bush business busy butter button buzz
cabin cable cactus cafe cage cake call calm camel camera camp campus canal cancel candle candy cane cannon canoe canon canvas canyon cap cape capital captain capture car carbon card care career careful carpet carrot carry cart carve case cash casino cast castle casual cat catch category cater cattle cause caution cave cease cedar ceiling cell cement center central century cereal certain chain chair chalk challenge chamber champ chance change channel chaos chapter charge charm chart chase chat cheap check cheek cheer cheese chef cherry chest chew chicken chief child chill chime chimney chin chip choice choose chop chord chorus chosen chrome church cider cinema circle circuit circus city claim clamp clang clap clarity clash clasp class classic clause claw clay clean clear clerk clever click client cliff climb cling clinic clip cloak clock clone close closet cloth cloud clove clover clown club clue clumsy cluster coach coal coast coat cobra cocoa coconut code coffee coil coin cold collar collect college colony color column comb combat combine come comedy comfort comic coming command comment commit common company compare compass compel compete compile complex comply compose computer concept concern concert conclude concrete condition conduct confer confess confirm conflict confuse connect conquer consent consider consist console construct consult consume contact contain content contest context continue contract contrast control convert convey cook cookie cool copper copy coral cord core cork corn corner correct corridor cost costume cotton couch cough could council count counter country county couple coupon courage course court cousin cover cow cowboy cozy crab crack craft crane crash crate crawl craze crazy cream create creature credit creek creep crest crew cricket crime crisp critic crop cross crow crowd crown crucial crude cruise crumb crunch crush crust crystal cube cucumber culture cup cupboard curb cure curious curl current curry curse curtain curve cushion custom cute cycle
dagger daily dairy daisy dam damage damp dance danger dare dark darling dart dash data date daughter dawn day dead deal dear debate decade decay decent decide decimal deck declare decline decorate decrease deep deer defeat defend defense define degree delay delete delight deliver demand denim dense dental dent depart depend depict deploy depot depth derive descend describe desert design desk despair despite dessert destroy detail detect deter develop device devil devote dial dialog diamond diary dice dictionary die diesel diet differ digest digital dignity dim dime dine dinner dinosaur dip direct dirt dirty disable disagree discard discover discuss disease dish disk dismiss display dispute distance distant distinct distract disturb ditch dive diverge diverse divide divine dizzy dock doctor dodge dog doll dollar dolphin domain dome donate donkey donor door dose dot double doubt dough dove down dozen draft drag dragon drain drama dramatic drape draw drawer dread dream dress drift drill drink drip drive driver drop drought drown drum dry duck due duel duke dull dump dune dunk during dusk dust dusty duty dwarf dwell dynamic
each eager eagle ear early earn earth ease easily east easy echo eclipse edge edit editor educate effect effort egg eight either elastic elbow elder elect electric element elephant elevate elite else email embrace emerge emotion empire employ empty enable enchant encore end endless endure enemy energy enforce engage engine enhance enjoy enormous enough enrich enroll ensure enter entire entry envelope envy epic equal equip equipment era erase erode error erupt escape essay essence estate eternal ethic evaluate even evening event ever every everyone exact exam example exceed excel except exchange excite exclude excuse execute exercise exhale exist exit exotic expand expect expel expend expense expert expire explain explode explore export expose express extend extent extra extreme eye eyebrow
fabric face facet fact factor fade fail faint fair fairy faith fake fall false fame family famous fan fancy fang fantasy far fare farm farmer fashion fast fasten fat fatal fate father fault favor favorite fear feast feat feather feature fee feed feel fellow felt fence fender ferry festival fetch fever few fiber fiction field fierce fifteen fifth fifty fight figure file fill film filter final finance find fine finger finish finite fire fireplace firm first fish fist fit five fix flag flame flank flap flare flash flask flat flavor flaw flee fleet flesh flex flight fling flint flip float flock flood floor flora flour flow flower fluid fluke flush flute fly foam focus fog foil fold folk follow fond food fool foot football force ford forest forever forge forget forgive fork form formal format former formula fort forth fortune forty forum forward fossil foster found foundation four fox fraction fragile frame frank frantic fraud free freedom freeze freight french fresh fret friday friend friendly fringe frog front frost frown frozen fruit fuel fulfill full fume fun function fund funeral funny fur furnace fury fuse future
gadget gain galaxy gale gallery gallon gallop game gaming gap garage garbage garden garlic garment gas gasp gate gather gauge gave gaze gear gecko gem gender general generate generous genie genius gentle genuine germ gesture get ghost giant gift giggle ginger giraffe girl give glad glance glare glass glaze gleam glide glimpse globe gloom glory gloss glove glow glue gnaw goal goat goblet gold golden golf gone good goose gorge gorilla gossip got govern gown grab grace grade gradual grain grammar grand grant grape graph grasp grass grateful grave gravel gravity gray graze great greed greedy green greet grief grill grim grin grind grip grit groan groom groove gross ground group grove grow growth guard guess guest guide guild guilt guilty guitar gulf gull gulp gum gun gust gym
habit habitat hail hair half hall halo halt hammer hammock hamster hand handle handy hang happen happy harbor hard harden hardy harm harmony harp harsh harvest hat hatch hate haul haunt have haven hawk hay hazard haze head heal health healthy heap hear heart hearth heat heaven heavy hedge heel height heir held helicopter hello helmet help helpful hemp hen herb herd here hero heroic hidden hide high highway hike hill hinge hint hip hire hiss history hit hive hobby hockey hold hole holiday hollow holly home honest honey honor hood hoof hook hoop hop hope horizon horn horse hose host hot hotel hound hour house hover how huge hull hum human humble humid humor hump hundred hung hunger hungry hunt hunter hurdle hurl hurricane hurry hurt husband hush hut hybrid hymn
ice icicle icing icon idea ideal identical identify identity idle idol igloo ignore iguana image imagine imitate immense immune impact impair imply import impose impress improve impulse inch include income increase indeed index indicate indoor induce industry infant infect infer infinite inform inhale inherit initial inject injure ink inlaid inlet inner innocent input inquiry insect insert inside insight inspect inspire install instance instead instinct instruct insult intact integer intend intense intent interact interest interior internal into invade invalid invent invest invite iron island isolate issue item ivory
jacket jade jaguar jail jam jar jasmine java jaw jazz jealous jelly jersey jet jewel jigsaw job jog join joint joke jolly jolt journal journey joy judge judo juggle juice juicy july jump junction june jungle junior juniper junk jury just justice justify
karate kayak keel keen keep kelp kennel ketchup kettle key keyboard kick kid kidney kind kindle king kingdom kiss kit kitchen kite kitten kiwi knee kneel knife knight knit knob knock knot know knowledge knuckle koala
label labor lace lack ladder ladle lady lagoon lake lamb lamp lance land landscape lane language lantern lap laptop large laser lash last latch late later latin laugh launch laundry lava lawn lawyer lay layer lazy lead leader leaf league leak lean leap learn lease leash least leather leave lecture ledge left leg legacy legal legend lemon lend length lens leopard less lesson let letter lettuce level lever liberty library license lid life lift light likely lilac limb lime limit limp line linen liner link lion lip liquid list listen literal litter little live liver lizard load loaf loan lobby lobster local locate lock locker locus lodge loft lofty logic logo lone long look loop loose lord lose loss lost lot lotus loud lounge love lover low lower loyal luck lucky luggage lumber lunar lunch lung lure lurk lush luxury
macaroni machine mad madam made magazine magic magnet magnetic maid mail main maintain major make maker male mall mallet malt mammal manage mango mania manner mansion manual many map maple marble march margin marine mark market maroon marry marsh marshal mask mason mass massive mast master match mate material math matrix matter mature maximum may maybe mayor maze meadow meal mean meantime meanwhile measure meat mechanic medal media medical medium meet melody melon melt member memo memory men mend mental mention menu merchant mercy merge merit merry mesh message metal meteor meter method metric mice micro middle midnight might mighty mild mile milk mill million mimic mind mine mineral mingle mini minimum minor mint minus minute miracle mirror misery miss missile mission mist mistake miter mix mixer mobile mock mode model modern modest modify moist moisture mold mole moment monarch money monitor monkey month monument mood moon moose moral more morning mortal mortar mosaic moss most motel moth mother motion motive motor mount mountain mouse mouth move movie much mud muffin mug mule multiply mummy muscle museum mushroom music musk must mustang mute mutual mystery mystic
myth nail naive name napkin narrow nation native natural naval navy near neat nebula neck nectar need needle negative neglect neighbor neither neon nephew nerve nest net network neutral never new news next nice nickel niece night nimble nine noble nod noise noisy nomad none noodle noon normal north nose notable note nothing notice notify notion noun novel november nowhere nucleus nudge number nurse nut nylon
oak oar oasis oat oath obey object oblige obscure observe obtain obvious occasion ocean octagon october odd odor offend offer office officer often oil okay old olive omega omit once onion online only onset onto opal open opera operate opinion oppose optic option orange orbit orchard orchid order ordinary organ organic origin ornament orphan ostrich other otter ought ounce our out outcome outer outfit outing outline output outside oval oven over overall overcome overflow overhead overlap overlook override oversee owe owl own owner oxygen oyster
pace pack package packet pad paddle page paid pail pain paint pair palace pale palm pan pancake panda panel panic panther pants paper parachute parade paradise paradox parcel pardon parent park parka parrot part partial particle partner party pass passage passion passive past pasta paste pastry patch path patience patient patio patrol pattern pause pave paw pay peace peach peacock peak peanut pear pearl pebble pecan pedal peel peer pelican pen penalty pencil penguin penny people pepper percent perch perfect perform perfume perhaps period perish permit person pest pet petal phantom phase phone photo phrase piano pick picnic picture pie piece pier pigeon pike pile pill pillar pillow pilot pin pinch pine pink pint pioneer pipe pirate pistol pit pitch pivot pizza place plaid plain plan planet plank plant plastic plate platform play player plaza plead pleasant please pledge plenty pliers plot plow pluck plug plum plume plump plunge plus plush pocket pod poem poet point poison poke polar pole police policy polish polite pollen polo pond pony pool poor pop popcorn poplar porch pork port portal portion portrait pose positive possess possible post poster potato pouch pound pour powder power praise prank prawn pray prayer preach precise predict prefer prefix prepare present preserve press pressure pretend pretty prevail prevent preview prey price pride priest primary prime prince princess print prior prism prison privacy private prize probe problem proceed process produce product profit program progress project promise promote prompt prong proof prop proper property prophet propose protect proud prove provide province prune pub public publish puddle puff pull pulley pulp pulse pump pumpkin punch pupil puppet puppy purchase pure purple purpose purse pursue push put puzzle pyramid python
quack quad quail quake quality quantity quantum quarrel quarry quart quarter quartz queen quench query quest question quick quiet quill quilt quince quit quite quiver quiz quota quote
rabbit race raccoon rack racket radar radial radiant radio radish radius raft rag rage raid rail rain rainbow raise raisin rake rally ram ramp ranch random range rank rapid rare raspberry rat rate ratio rattle raven raw ray razor reach react read ready real reality realize realm reap reason rebel recall receipt receive recent recipe record recover recycle red reduce reed reef reel refer reflect reform refuge refund refuse regard region register regret regular reject relate relax relay release relic relief relieve rely remain remark remedy remember remind remote remove render renew rent repair repeat repel replace replay reply report require rescue research resemble reserve reset reside resident resign resist resolve resort resource respect respond rest restore result retail retain retire retreat return reveal revenge revenue reverse review revise revive reward rhythm rib ribbon rice rich riddle ride ridge rifle right rigid rim ring rinse riot rip ripe ripple rise risk ritual river road roam roar roast robe robin robot rock rocket rod rodeo role roll roller romance roof room rooster root rope rose rotary rotate rotten rough round route routine row royal rub rubber ruby rudder rude rug rugby ruin rule ruler rumble rumor run runway rural rush rust rustic rusty
sacred saddle safe safety saffron sage sail sailor saint salad salary sale salmon salon salt salute same sample sand sandal sandwich sandy sane sap sapphire sardine sat satin satisfy sauce saucer sauna save savior savor savvy saw scale scalp scam scan scar scarce scare scarf scarlet scatter scene scent schedule scheme scholar school science scissors scoop scooter scope score scorn scorpion scout scrap scrape scratch scream screen screw script scroll scrub scuba sculpture sea seal seam search season seat second secret section sector secure seed seek seem segment seize select self sell seller send senior sense sensor sentence separate sequel sequence serene series serious serve server service session set settle seven several severe sew shade shadow shaft shake shall shallow sham shame shape share shark sharp shave shawl shear shed sheep sheer sheet shelf shell shelter shepherd sheriff shield shift shine shiny ship shirt shiver shock shoe shoot shop shore short shorts shot should shoulder shout shove shovel show shower shred shriek shrill shrimp shrink shrub shrug shuffle shut shutter shuttle shy sick side siege sieve sigh sight sign signal silent silk sill silly silver similar simple since sincerely sing singer single sink sip siren sister sit site sixth sixty size skate skeleton sketch ski skill skillet skin skip skirt skull sky slab slack slam slant slap slash slate slave sled sleep sleet sleeve sleigh slender slice slick slide slight slim slime sling slip slit slope slot slow slug slump slush sly smack small smart smash smear smell smile smirk smoke smooth snack snail snake snap snare snarl sneak sneaker sneeze sniff snip snore snow snug soak soap soar soccer social sock soda sofa soft soil solar sold soldier solid solo solution solve some someone something sonar song sonic soon soothe sore sorrow sorry sort soul sound soup sour source south space spade span spare spark sparrow spawn speak speaker spear special species specific speech speed spell spend sphere spice spider spike spill spin spine spiral spirit splash split spoil spoke sponge sponsor spoon sport spot spout spray spread spring sprint sprout spruce spur spy square squash squat squeak squeeze squid squirrel stab stable stack stadium staff stage stain stair stake stale stalk stall stamp stand standard staple star starch stare stark start starve state static station statue stay steady steak steal steam steel steep steer stem step stereo stern stew stick sticker sticky stiff still sting stink stir stock stomach stone stool stoop stop storage store storm story stove straight strain strand strange strap straw stray streak stream street strength stress stretch strict stride strike string strip stripe strive stroke stroll strong struck structure struggle stub stuck student studio study stuff stumble stump stun stunt style subject submit subway succeed success such suck sudden suffer sugar suggest suit suite sulfur sulk sum summer summit sun sundae sunflower sunny sunrise sunset super superb superior supply support suppose supreme sure surface surge surgeon surplus surprise surround survey survive suspect swallow swamp swan swap swarm sway swear sweat sweater sweep sweet swell swept swift swim swing swipe swirl switch sword swore symbol symptom syrup system
table tablet tackle taco tactic tag tail tailor take tale talent talk tall tame tan tank tap tape tar target tariff task taste tasty tattoo tavern tax taxi tea teach teacher team tear tease tech teen teeth tell temper temple tempo tempt ten tender tennis tense tent term terminal terrain test text texture thank thaw theater theme then theory there thermal these thick thief thigh thin thing think third thirst thirty this thorn those though thought thousand thrash thread threat three threshold threw thrift thrill thrive throat throne through throw thumb thunder thus ticket tickle tide tidy tie tiger tight tile tilt timber time timid tin tiny tip tire tired tissue title toast today toe toffee together toil token told toll tomato tomorrow tone tongue tonic tonight too tool tooth top topic topaz torch torment tornado torrent tortoise toss total touch tough tour tourist toward towel tower town toxic toy trace track tract trade tradition traffic trail train tram tramp trance trap trash travel tray treasure treat treaty tree trek tremble trench trend trial triangle tribe trick trim trio trip tripod triumph trivial troll troop trophy tropical trot trouble trout truck true truly trumpet trunk trust truth try tub tube tuck tuesday tug tulip tumble tuna tune tunnel turban turbine turkey turn turtle tusk tutor tweak twelve twenty twice twig twilight twin twist type typical tyrant
ugly umbrella umpire unable uncle under undergo understand undertake undo unfair unfold unhappy uniform union unique unit unite unity universe unknown unlock until unusual update upgrade uphold upon upper upright uproar upset urban urge urgent usage use useful usher usual utility utilize utter
vacant vacation vaccine vacuum vague vain vale valid valley valor value valve van vanish vanity vapor variety various vary vase vast vault veal vector vegan veggie vehicle veil vein velvet vendor venture verb verdict verify verse version vertical very vessel vest veteran via vibrant video view vigor villa village vine vinegar vinyl violet violin viper viral virtual virtue virus visible visit visual vital vivid vocal voice void volcano volume vote vow vowel voyage
wade wafer waffle wag wage wagon waist wait wake walk wall wallet walnut walrus waltz wand wander want war ward warm warmth warn warp warrior wash wasp waste watch water wave wax way weak wealth weapon wear weary weather weave web wedding wedge week weekend weekly weigh weight weird welcome weld well west wet whale wheat wheel when where which while whim whine whip whirl whisk whisper whistle white whole whom why wide width wife wild will willow win wind window wine wing wink winner winter wipe wire wisdom wise wish wit witch with within without witness wizard wolf woman wonder wood wooden wool word work worker world worm worry worse worship worst worth worthy would wound wrap wrath wreath wreck wren wrench wrestle wrist write writer wrong
yacht yam yank yard yarn yawn year yeast yell yellow yes yet yield yogurt yoke young your youth zebra zero zest zigzag zinc zipper zone zoom
`.toUpperCase().split(/\s+/).filter(w => w.length >= 2);

const WB_WORD_SET = new Set(WB_RAW_WORDS);
const WB_WORDS = Array.from(WB_WORD_SET);
const WB_VERIFIED_CACHE = new Set();
const WB_INVALID_CACHE = new Set();

const WB_SUB_COUNTS = new Map();
for (const w of WB_WORD_SET) {
    const seen = new Set();
    for (const len of [2, 3]) {
        for (let i = 0; i <= w.length - len; i++) {
            const sub = w.slice(i, i + len);
            if (!seen.has(sub)) {
                seen.add(sub);
                WB_SUB_COUNTS.set(sub, (WB_SUB_COUNTS.get(sub) || 0) + 1);
            }
        }
    }
}
const WB_PROMPTS = { easy: [], normal: [], hard: [] };
for (const [sub, c] of WB_SUB_COUNTS.entries()) {
    if (sub.length === 2 && c >= 14) WB_PROMPTS.easy.push(sub);
    if ((sub.length === 2 && c >= 6) || (sub.length === 3 && c >= 6)) WB_PROMPTS.normal.push(sub);
    if (sub.length === 3 && c >= 2 && c <= 10) WB_PROMPTS.hard.push(sub);
}

function sanitizeWbSessionId(val) {
    if (typeof val !== 'string') return '';
    return val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
}

function normalizeWbSettings(current, patch) {
    const next = { ...current };
    if (!isPlainObject(patch)) return next;
    if (patch.lives !== undefined) {
        const lives = Math.round(Number(patch.lives));
        if (Number.isFinite(lives)) next.lives = Math.min(5, Math.max(2, lives));
    }
    if (patch.turnDuration !== undefined) {
        const dur = Math.round(Number(patch.turnDuration));
        if (Number.isFinite(dur)) next.turnDuration = Math.min(20, Math.max(5, dur));
    }
    if (patch.difficulty === 'easy' || patch.difficulty === 'normal' || patch.difficulty === 'hard') {
        next.difficulty = patch.difficulty;
    }
    if (patch.dictMode === 'hybrid' || patch.dictMode === 'relaxed') {
        next.dictMode = patch.dictMode;
    }
    if (patch.bonusLetters !== undefined) {
        next.bonusLetters = Boolean(patch.bonusLetters);
    }
    return next;
}

function wbNextEventId(room) {
    room.eventSeq += 1;
    return `${room.code}_${room.eventSeq}_${Date.now()}`;
}

function wbPickPrompt(diff, avoid) {
    const pool = (WB_PROMPTS[diff] && WB_PROMPTS[diff].length) ? WB_PROMPTS[diff] : WB_PROMPTS.easy;
    for (let i = 0; i < 12; i++) {
        const p = pool[Math.floor(Math.random() * pool.length)];
        if (p !== avoid) return p;
    }
    return pool[0] || 'TH';
}

function clearWbTimers(room) {
    if (!room) return;
    if (room.explodeTimer) {
        clearTimeout(room.explodeTimer);
        room.explodeTimer = null;
    }
    if (room.nextTurnTimer) {
        clearTimeout(room.nextTurnTimer);
        room.nextTurnTimer = null;
    }
    if (room.botThinkTimer) {
        clearTimeout(room.botThinkTimer);
        room.botThinkTimer = null;
    }
    if (room.botTypeInterval) {
        clearInterval(room.botTypeInterval);
        room.botTypeInterval = null;
    }
    if (room.dictAbort) {
        try { room.dictAbort.abort(); } catch (_err) {}
        room.dictAbort = null;
    }
}

function clearWbDisconnectTimers(room) {
    if (!room || !room.disconnectTimers) return;
    for (const timer of room.disconnectTimers.values()) {
        clearTimeout(timer);
    }
    room.disconnectTimers.clear();
}

function serializeWbRoom(room) {
    const players = {};
    for (const uid of room.playerOrder) {
        const p = room.players[uid];
        if (!p) continue;
        players[uid] = {
            uid: p.uid,
            name: p.name,
            avatar: p.avatar,
            isBot: Boolean(p.isBot),
            connected: p.connected !== false,
            lives: p.lives,
            maxLives: p.maxLives,
            alive: Boolean(p.alive),
            spectator: Boolean(p.spectator),
            wordsSolved: p.wordsSolved,
            wins: p.wins,
            streak: p.streak,
            bonusLetters: Array.isArray(p.bonusLetters) ? p.bonusLetters.slice() : [],
            lastWord: p.lastWord || '',
            lastInput: p.lastInput || ''
        };
    }
    return {
        code: room.code,
        hostId: room.hostId,
        status: room.status,
        serverNow: Date.now(),
        settings: {
            lives: room.settings.lives,
            turnDuration: room.settings.turnDuration,
            difficulty: room.settings.difficulty,
            dictMode: room.settings.dictMode,
            bonusLetters: Boolean(room.settings.bonusLetters)
        },
        playerOrder: room.playerOrder.slice(),
        players,
        activePlayerId: room.activePlayerId,
        prompt: room.prompt,
        turnStartTime: room.turnStartTime,
        turnDeadline: room.turnDeadline,
        turnDuration: room.turnDuration,
        roundNumber: room.roundNumber,
        turnCount: room.turnCount,
        usedCount: room.usedCount,
        recentWords: room.recentWords.slice(),
        winnerId: room.winnerId,
        validating: Boolean(room.validating),
        pausedRemainingMs: room.pausedRemainingMs,
        lastEvent: room.lastEvent ? { ...room.lastEvent } : null
    };
}

function broadcastWbState(room) {
    if (!room) return;
    broadcastToMapMembers(room.members, {
        type: 'wb_state',
        room: serializeWbRoom(room)
    });
}

function broadcastWbSystemChat(room, text, kind = 'system') {
    if (!room) return;
    broadcastToMapMembers(room.members, {
        type: 'wb_chat',
        msg: {
            sender: 'System',
            text,
            kind,
            ts: Date.now()
        }
    });
}

function wbScheduleExplosion(room, expectedTurnCount, delayMs) {
    if (room.explodeTimer) {
        clearTimeout(room.explodeTimer);
        room.explodeTimer = null;
    }
    room.explodeTimer = setTimeout(() => {
        room.explodeTimer = null;
        if (
            wbRooms.get(room.code) !== room ||
            room.status !== 'playing' ||
            room.turnCount !== expectedTurnCount ||
            room.validating ||
            room.exploding
        ) {
            return;
        }
        // Cancel any pending bot typing before resolving explosion
        if (room.botThinkTimer) {
            clearTimeout(room.botThinkTimer);
            room.botThinkTimer = null;
        }
        if (room.botTypeInterval) {
            clearInterval(room.botTypeInterval);
            room.botTypeInterval = null;
        }

        const victimId = room.activePlayerId;
        const victim = victimId ? room.players[victimId] : null;
        if (!victim) {
            wbNextTurn(room, victimId, true);
            return;
        }

        room.exploding = true;
        room.turnDeadline = Date.now();
        victim.lives = Math.max(0, victim.lives - 1);
        victim.streak = 0;
        victim.lastInput = '';
        if (victim.lives === 0) victim.alive = false;

        room.lastEvent = {
            id: wbNextEventId(room),
            type: 'exploded',
            name: victim.name,
            avatar: victim.avatar,
            eliminated: victim.lives === 0
        };
        broadcastWbState(room);

        room.nextTurnTimer = setTimeout(() => {
            room.nextTurnTimer = null;
            if (
                wbRooms.get(room.code) !== room ||
                room.status !== 'playing' ||
                room.turnCount !== expectedTurnCount
            ) {
                return;
            }
            wbNextTurn(room, victimId, true);
        }, 1100);
    }, Math.max(0, delayMs));
}

function wbNextTurn(room, fromId, newPrompt, fallbackNextIdx = null) {
    clearWbTimers(room);
    room.exploding = false;
    room.validating = false;
    room.pausedRemainingMs = null;

    const alive = room.playerOrder.filter(uid => {
        const p = room.players[uid];
        return p && p.alive && !p.spectator;
    });

    if (alive.length <= 1) {
        room.status = 'finished';
        room.activePlayerId = null;
        room.turnStartTime = 0;
        room.turnDeadline = 0;
        room.winnerId = alive[0] || null;

        if (room.winnerId && room.players[room.winnerId]) {
            const winner = room.players[room.winnerId];
            winner.wins += 1;
            room.lastEvent = {
                id: wbNextEventId(room),
                type: 'winner',
                name: winner.name,
                avatar: winner.avatar
            };
            broadcastWbSystemChat(room, `🏆 ${winner.avatar} ${winner.name} wins the match!`, 'win');
        }
        broadcastWbState(room);
        return;
    }

    let nextId = alive[0];
    if (fromId && room.playerOrder.includes(fromId)) {
        const startIdx = room.playerOrder.indexOf(fromId);
        for (let step = 1; step <= room.playerOrder.length; step++) {
            const uid = room.playerOrder[(startIdx + step) % room.playerOrder.length];
            if (room.players[uid] && room.players[uid].alive && !room.players[uid].spectator) {
                nextId = uid;
                break;
            }
        }
    } else if (typeof fallbackNextIdx === 'number' && room.playerOrder.length > 0) {
        const startIdx = ((fallbackNextIdx % room.playerOrder.length) + room.playerOrder.length) % room.playerOrder.length;
        for (let step = 0; step < room.playerOrder.length; step++) {
            const uid = room.playerOrder[(startIdx + step) % room.playerOrder.length];
            if (room.players[uid] && room.players[uid].alive && !room.players[uid].spectator) {
                nextId = uid;
                break;
            }
        }
    } else {
        nextId = alive[Math.floor(Math.random() * alive.length)];
    }

    room.turnCount += 1;
    room.roundNumber = Math.max(room.roundNumber || 1, Math.ceil(room.turnCount / alive.length));
    room.activePlayerId = nextId;
    room.lastTurnIndex = room.playerOrder.indexOf(nextId);
    room.extChecksThisTurn = 0;

    if (newPrompt || !room.prompt) {
        room.prompt = wbPickPrompt(room.settings.difficulty, room.prompt);
    }
    room.players[nextId].lastInput = '';

    const shrink = Math.min(4, Math.floor(room.turnCount / 8));
    room.turnDuration = Math.max(5, room.settings.turnDuration - shrink);
    room.turnStartTime = Date.now();
    room.turnDeadline = room.turnStartTime + room.turnDuration * 1000;

    broadcastWbState(room);

    const tc = room.turnCount;
    wbScheduleExplosion(room, tc, room.turnDuration * 1000);

    const activePlayer = room.players[nextId];
    if (activePlayer && activePlayer.isBot) {
        const matches = WB_WORDS.filter(w => w.includes(room.prompt) && !room.usedSet.has(w) && w.length <= 15);
        const solveChance = room.settings.difficulty === 'hard'
            ? 0.68
            : (room.settings.difficulty === 'easy' ? 0.88 : 0.82);

        if (matches.length > 0 && Math.random() < solveChance) {
            const chosen = matches[Math.floor(Math.random() * matches.length)];
            const typeStepMs = 125;
            const totalTypeMs = (chosen.length + 1) * typeStepMs;
            const maxDelay = Math.max(250, room.turnDuration * 1000 - totalTypeMs - 550);
            const thinkDelay = Math.min(900 + Math.random() * 1100, maxDelay);
            let idx = 0;

            room.botThinkTimer = setTimeout(() => {
                room.botThinkTimer = null;
                if (
                    wbRooms.get(room.code) !== room ||
                    room.status !== 'playing' ||
                    room.turnCount !== tc ||
                    room.activePlayerId !== nextId ||
                    room.validating ||
                    room.exploding
                ) {
                    return;
                }
                room.botTypeInterval = setInterval(() => {
                    if (
                        wbRooms.get(room.code) !== room ||
                        room.status !== 'playing' ||
                        room.turnCount !== tc ||
                        room.activePlayerId !== nextId ||
                        room.validating ||
                        room.exploding
                    ) {
                        clearInterval(room.botTypeInterval);
                        room.botTypeInterval = null;
                        return;
                    }
                    const bot = room.players[nextId];
                    if (!bot) {
                        clearInterval(room.botTypeInterval);
                        room.botTypeInterval = null;
                        return;
                    }
                    if (idx < chosen.length) {
                        bot.lastInput = chosen.slice(0, ++idx);
                        broadcastToMapMembers(room.members, {
                            type: 'wb_typing',
                            uid: nextId,
                            text: bot.lastInput
                        });
                    } else {
                        clearInterval(room.botTypeInterval);
                        room.botTypeInterval = null;
                        wbAcceptWord(room, nextId, chosen);
                    }
                }, typeStepMs);
            }, thinkDelay);
        }
    }
}

function wbAcceptWord(room, uid, wordUpper) {
    clearWbTimers(room);
    const p = room.players[uid];
    if (!p) {
        wbNextTurn(room, uid, true);
        return;
    }

    room.validating = false;
    room.exploding = false;
    room.pausedRemainingMs = null;
    room.usedSet.add(wordUpper);
    room.usedCount = room.usedSet.size;
    room.recentWords.push({ word: wordUpper, by: p.name, prompt: room.prompt });
    if (room.recentWords.length > 40) room.recentWords.shift();

    p.wordsSolved += 1;
    p.streak += 1;
    p.lastWord = wordUpper;
    p.lastInput = '';

    let gotHeart = false;
    if (room.settings.bonusLetters) {
        const set = new Set(Array.isArray(p.bonusLetters) ? p.bonusLetters : []);
        for (const ch of wordUpper) {
            if (WB_BONUS_ALPHABET.includes(ch)) set.add(ch);
        }
        if (set.size >= WB_BONUS_ALPHABET.length) {
            p.bonusLetters = [];
            if (p.lives < room.settings.lives + 1) {
                p.lives += 1;
                p.maxLives = Math.max(p.maxLives, p.lives);
                gotHeart = true;
            }
        } else {
            p.bonusLetters = Array.from(set);
        }
    }

    room.lastEvent = {
        id: wbNextEventId(room),
        type: gotHeart ? 'bonus' : 'solved',
        name: p.name,
        avatar: p.avatar,
        word: wordUpper
    };

    const member = room.members.get(uid);
    if (member) {
        sendJson(member.ws, { type: 'wb_feedback', ok: true });
    }

    wbNextTurn(room, uid, true);
}

async function wbHandleSubmit(client, room, rawWord) {
    if (
        wbRooms.get(room.code) !== room ||
        room.status !== 'playing' ||
        room.activePlayerId !== client.id ||
        room.validating ||
        room.exploding
    ) {
        return;
    }

    const player = room.players[client.id];
    if (!player || !player.alive || player.spectator) return;

    const word = String(rawWord || '').trim().toUpperCase();
    const reject = (uid, reason) => {
        const m = room.members.get(uid);
        const target = room.players[uid];
        if (target) target.lastInput = '';
        if (m) sendJson(m.ws, { type: 'wb_feedback', ok: false, reason });
        broadcastToMapMembers(room.members, { type: 'wb_typing', uid, text: '' }, uid);
    };

    if (!/^[A-Z]{2,32}$/.test(word)) {
        reject(client.id, 'Letters only (min 2 characters).');
        return;
    }
    if (!word.includes(room.prompt)) {
        reject(client.id, `Word must contain "${room.prompt}".`);
        return;
    }
    if (room.usedSet.has(word)) {
        reject(client.id, `"${word}" was already used!`);
        return;
    }

    if (
        WB_WORD_SET.has(word) ||
        WB_VERIFIED_CACHE.has(word) ||
        (room.settings.dictMode === 'relaxed' && word.length >= 3 && /[AEIOUY]/.test(word))
    ) {
        wbAcceptWord(room, client.id, word);
        return;
    }

    if (WB_INVALID_CACHE.has(word)) {
        reject(client.id, `"${word}" isn't in the dictionary!`);
        return;
    }

    if (room.extChecksThisTurn >= WB_MAX_EXT_CHECKS_PER_TURN) {
        reject(client.id, `"${word}" isn't in the dictionary!`);
        return;
    }

    if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
        if (word.length >= 3 && /[AEIOUY]/.test(word)) {
            wbAcceptWord(room, client.id, word);
        } else {
            reject(client.id, `"${word}" isn't in the dictionary!`);
        }
        return;
    }

    // Pause fuse timer while querying dictionaryapi.dev
    const expectedTurnCount = room.turnCount;
    const remainingBefore = Math.max(250, room.turnDeadline - Date.now());
    room.extChecksThisTurn += 1;

    if (room.explodeTimer) {
        clearTimeout(room.explodeTimer);
        room.explodeTimer = null;
    }
    room.validating = true;
    room.pausedRemainingMs = remainingBefore;
    broadcastWbState(room);

    const controller = new AbortController();
    room.dictAbort = controller;
    const abortTimer = setTimeout(() => controller.abort(), WB_DICT_TIMEOUT_MS);

    let isValid = null;
    try {
        const res = await fetch(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
            { signal: controller.signal }
        );
        if (res.ok) isValid = true;
        else if (res.status === 404) isValid = false;
    } catch (_err) {
        isValid = null;
    } finally {
        clearTimeout(abortTimer);
        if (room.dictAbort === controller) room.dictAbort = null;
    }

    if (
        wbRooms.get(room.code) !== room ||
        room.status !== 'playing' ||
        room.turnCount !== expectedTurnCount ||
        room.exploding ||
        !room.activePlayerId
    ) {
        return;
    }

    // Use live activePlayerId in case the player reconnected mid-lookup
    const activeUid = room.activePlayerId;
    room.validating = false;
    room.pausedRemainingMs = null;

    if (isValid === true) {
        addToBoundedSet(WB_VERIFIED_CACHE, word, WB_MAX_CACHE_SIZE);
        wbAcceptWord(room, activeUid, word);
        return;
    }
    if (isValid === false) {
        addToBoundedSet(WB_INVALID_CACHE, word, WB_MAX_CACHE_SIZE);
        room.turnDeadline = Date.now() + remainingBefore;
        wbScheduleExplosion(room, expectedTurnCount, remainingBefore);
        broadcastWbState(room);
        reject(activeUid, `"${word}" isn't in the dictionary!`);
        return;
    }

    // API timeout / network error fallback matches Solo Practice
    if (word.length >= 3 && /[AEIOUY]/.test(word)) {
        wbAcceptWord(room, activeUid, word);
        return;
    }

    room.turnDeadline = Date.now() + remainingBefore;
    wbScheduleExplosion(room, expectedTurnCount, remainingBefore);
    broadcastWbState(room);
    reject(activeUid, `"${word}" isn't in the dictionary!`);
}

function finalizeRemoveWbPlayer(room, uid) {
    if (!room || wbRooms.get(room.code) !== room) return;

    const timer = room.disconnectTimers.get(uid);
    if (timer) {
        clearTimeout(timer);
        room.disconnectTimers.delete(uid);
    }
    for (const [sid, mappedUid] of room.sessions.entries()) {
        if (mappedUid === uid) room.sessions.delete(sid);
    }

    const p = room.players[uid];
    if (!p) return;

    const leavingName = p.name || 'Player';
    const wasActiveTurn = room.status === 'playing' && room.activePlayerId === uid;
    const wasIndex = room.playerOrder.indexOf(uid);

    delete room.players[uid];
    room.playerOrder = room.playerOrder.filter(id => id !== uid);

    const remainingHumans = room.playerOrder.filter(id => room.players[id] && !room.players[id].isBot);
    if (remainingHumans.length === 0) {
        clearWbTimers(room);
        clearWbDisconnectTimers(room);
        wbRooms.delete(room.code);
        return;
    }

    if (!remainingHumans.includes(room.hostId)) {
        const connectedHuman = remainingHumans.find(id => room.members.has(id));
        room.hostId = connectedHuman || remainingHumans[0];
    }

    broadcastWbSystemChat(room, `${leavingName} left the room.`);

    if (room.status === 'playing') {
        if (wasIndex >= 0 && wasIndex < room.lastTurnIndex) {
            room.lastTurnIndex -= 1;
        }
        const alive = room.playerOrder.filter(id => {
            const pl = room.players[id];
            return pl && pl.alive && !pl.spectator;
        });
        if (alive.length <= 1) {
            wbNextTurn(room, null, false);
            return;
        }
        if (wasActiveTurn) {
            wbNextTurn(room, null, true, wasIndex >= 0 ? wasIndex : 0);
            return;
        }
    }

    broadcastWbState(room);
}

function removeClientFromWbRoom(client, graceful = false) {
    if (!client.wbRoomCode) return;
    const code = client.wbRoomCode;
    client.wbRoomCode = null;
    const room = wbRooms.get(code);
    if (!room) return;

    const member = room.members.get(client.id);
    if (member && member.client && member.client !== client) return;
    room.members.delete(client.id);

    const p = room.players[client.id];
    if (!p) return;

    let hasSession = false;
    for (const mappedUid of room.sessions.values()) {
        if (mappedUid === client.id) {
            hasSession = true;
            break;
        }
    }

    if (graceful && hasSession) {
        p.connected = false;
        const oldTimer = room.disconnectTimers.get(client.id);
        if (oldTimer) clearTimeout(oldTimer);
        const expiredUid = client.id;
        const timer = setTimeout(() => {
            if (
                wbRooms.get(code) === room &&
                room.disconnectTimers.get(expiredUid) === timer &&
                !room.members.has(expiredUid)
            ) {
                finalizeRemoveWbPlayer(room, expiredUid);
            }
        }, WB_DISCONNECT_GRACE_MS);
        timer.unref();
        room.disconnectTimers.set(expiredUid, timer);
        broadcastWbState(room);
        return;
    }

    finalizeRemoveWbPlayer(room, client.id);
}

function cleanupClient(client) {
    removeClientFromRoom(client);
    removeClientFromGpRoom(client);
    removeClientFromGioRoom(client);
    detachClientFromTaRoom(client);
    removeClientFromWbRoom(client, true);
}

// ============================================================================
// 6. WEBSOCKET MESSAGE ROUTER
// ============================================================================
wss.on('connection', (ws) => {
    const client = {
        id: crypto.randomBytes(6).toString('hex'),
        ws,
        roomCode: null,
        gpRoomCode: null,
        gioRoomCode: null,
        taRoomCode: null,
        wbRoomCode: null,
        lastWbChatTs: 0
    };

    ws.isAlive = true;
    ws.on('pong', () => {
        ws.isAlive = true;
    });

    sendJson(ws, { type: 'welcome', id: client.id });

    ws.on('message', (rawBuffer) => {
        let msg;
        try {
            msg = JSON.parse(rawBuffer.toString());
        } catch (_err) {
            return;
        }
        if (!msg || typeof msg.type !== 'string') return;

        try {
        switch (msg.type) {
            // ---------------- CRAZY CATTLE 3D ----------------
            case 'create_room': {
                removeClientFromRoom(client);
                const code = generateRoomCode(rooms, 4);
                const biome = ['meadow', 'alpine', 'volcanic'].includes(msg.biome) ? msg.biome : 'meadow';
                const room = {
                    code,
                    hostId: client.id,
                    biome,
                    inMatch: false,
                    members: new Map()
                };
                room.members.set(client.id, {
                    ws,
                    name: sanitizeString(msg.name, 'Rancher', 16),
                    breed: sanitizeString(msg.breed, 'holstein', 16),
                    skinStyle: sanitizeString(msg.skinStyle, 'holstein', 24),
                    hatId: sanitizeString(msg.hatId, 'none', 24)
                });
                rooms.set(code, room);
                client.roomCode = code;
                broadcastLobbyState(room);
                break;
            }

            case 'join_room': {
                const targetCode = sanitizeString(msg.code, '', 4).toUpperCase();
                const room = rooms.get(targetCode);
                if (!room) {
                    sendJson(ws, { type: 'error', message: `Room "${targetCode}" not found.` });
                    return;
                }
                // Avoid deleting the room if a solo host re-joins their own room code
                const alreadyInTarget = client.roomCode === targetCode && room.members.has(client.id);
                if (room.inMatch && !alreadyInTarget) {
                    sendJson(ws, { type: 'error', message: `Room "${targetCode}" is already in a match!` });
                    return;
                }
                if (room.members.size >= MAX_ROOM_SIZE && !alreadyInTarget) {
                    sendJson(ws, { type: 'error', message: `Room "${targetCode}" is full (12/12).` });
                    return;
                }
                if (!alreadyInTarget) {
                    removeClientFromRoom(client);
                }
                room.members.set(client.id, {
                    ws,
                    name: sanitizeString(msg.name, 'Rancher', 16),
                    breed: sanitizeString(msg.breed, 'holstein', 16),
                    skinStyle: sanitizeString(msg.skinStyle, 'holstein', 24),
                    hatId: sanitizeString(msg.hatId, 'none', 24)
                });
                client.roomCode = targetCode;
                broadcastLobbyState(room);
                break;
            }

            case 'leave_room':
                removeClientFromRoom(client);
                break;

            case 'update_loadout': {
                if (!client.roomCode) return;
                const room = rooms.get(client.roomCode);
                if (!room) return;
                const member = room.members.get(client.id);
                if (!member) return;

                member.name = sanitizeString(msg.name, member.name, 16);
                member.breed = sanitizeString(msg.breed, member.breed, 16);
                member.skinStyle = sanitizeString(msg.skinStyle, member.skinStyle, 24);
                member.hatId = sanitizeString(msg.hatId, member.hatId, 24);

                if (room.hostId === client.id && ['meadow', 'alpine', 'volcanic'].includes(msg.biome)) {
                    room.biome = msg.biome;
                }
                broadcastLobbyState(room);
                break;
            }

            case 'start_match': {
                if (!client.roomCode) return;
                const room = rooms.get(client.roomCode);
                if (!room || room.hostId !== client.id) return;

                if (['meadow', 'alpine', 'volcanic'].includes(msg.biome)) {
                    room.biome = msg.biome;
                }
                room.inMatch = true;
                broadcastToMapMembers(room.members, {
                    type: 'match_started',
                    biome: room.biome,
                    roster: serializeRoster(room)
                });
                break;
            }

            case 'return_lobby': {
                if (!client.roomCode) return;
                const room = rooms.get(client.roomCode);
                if (!room || room.hostId !== client.id) return;
                room.inMatch = false;
                broadcastLobbyState(room);
                break;
            }

            case 'state': {
                if (!client.roomCode) return;
                const room = rooms.get(client.roomCode);
                if (!room || !room.inMatch) return;
                broadcastToMapMembers(
                    room.members,
                    {
                        type: 'state',
                        id: client.id,
                        x: safeNum(msg.x),
                        y: safeNum(msg.y),
                        z: safeNum(msg.z),
                        vx: safeNum(msg.vx),
                        vy: safeNum(msg.vy),
                        vz: safeNum(msg.vz),
                        yaw: safeNum(msg.yaw),
                        pitch: safeNum(msg.pitch),
                        roll: safeNum(msg.roll),
                        isCharging: Boolean(msg.isCharging),
                        grounded: Boolean(msg.grounded)
                    },
                    client.id
                );
                break;
            }

            case 'impulse': {
                if (!client.roomCode || typeof msg.targetId !== 'string') return;
                const room = rooms.get(client.roomCode);
                if (!room || !room.inMatch) return;
                const target = room.members.get(msg.targetId);
                if (target) {
                    sendJson(target.ws, {
                        type: 'impulse',
                        fromId: client.id,
                        ix: safeNum(msg.ix),
                        iy: safeNum(msg.iy),
                        iz: safeNum(msg.iz),
                        ragdoll: Boolean(msg.ragdoll)
                    });
                }
                break;
            }

            case 'eliminated': {
                if (!client.roomCode) return;
                const room = rooms.get(client.roomCode);
                if (!room || !room.inMatch) return;
                broadcastToMapMembers(
                    room.members,
                    {
                        type: 'eliminated',
                        id: client.id,
                        killerId: typeof msg.killerId === 'string' ? msg.killerId.slice(0, 32) : null
                    },
                    client.id
                );
                break;
            }

            // ---------------- GARTIC PHONE ----------------
            case 'gp_create': {
                removeClientFromGpRoom(client);
                const code = generateRoomCode(gpRooms, 5);
                const nick = sanitizeString(msg.name, 'HostPlayer', 16);
                const avatar = sanitizeString(msg.avatar, '🦊', 16);
                const roomState = {
                    code,
                    hostId: client.id,
                    mode: 'normal',
                    status: 'lobby',
                    playerOrder: [client.id],
                    currentStep: 0,
                    totalSteps: 1,
                    stepStartTime: Date.now(),
                    stepDuration: 60,
                    submittedUids: [],
                    albumBookIndex: 0,
                    albumRevealStep: 0,
                    matchEpoch: 1,
                    players: {
                        [client.id]: {
                            uid: client.id,
                            name: nick,
                            avatar,
                            isBot: false,
                            joinedAt: Date.now()
                        }
                    }
                };
                const room = { code, state: roomState, entries: {}, members: new Map() };
                room.members.set(client.id, { ws });
                gpRooms.set(code, room);
                client.gpRoomCode = code;
                broadcastGpState(room);
                break;
            }

            case 'gp_join': {
                const code = sanitizeString(msg.code, '', 6).toUpperCase();
                const room = gpRooms.get(code);
                if (!room) {
                    sendJson(ws, { type: 'gp_error', message: `Room "${code}" not found!` });
                    return;
                }
                if (!isPlainObject(room.state.players)) room.state.players = {};
                if (!Array.isArray(room.state.playerOrder)) room.state.playerOrder = [];

                const alreadyInTarget = client.gpRoomCode === code && Boolean(room.state.players[client.id]);
                if (room.state.status !== 'lobby' && !room.state.players[client.id]) {
                    sendJson(ws, { type: 'gp_error', message: 'That match is already in progress!' });
                    return;
                }
                if (room.state.playerOrder.length >= MAX_ROOM_SIZE && !room.state.players[client.id]) {
                    sendJson(ws, { type: 'gp_error', message: 'Room is full (12/12)!' });
                    return;
                }
                if (!alreadyInTarget) {
                    removeClientFromGpRoom(client);
                }
                const nick = sanitizeString(msg.name, 'Friend', 16);
                const avatar = sanitizeString(msg.avatar, '🐼', 16);
                room.state.players[client.id] = {
                    uid: client.id,
                    name: nick,
                    avatar,
                    isBot: false,
                    joinedAt: room.state.players[client.id]?.joinedAt || Date.now()
                };
                if (!room.state.playerOrder.includes(client.id)) {
                    room.state.playerOrder.push(client.id);
                }
                room.members.set(client.id, { ws });
                client.gpRoomCode = code;
                broadcastGpState(room);
                break;
            }

            case 'gp_update': {
                if (!client.gpRoomCode) return;
                const room = gpRooms.get(client.gpRoomCode);
                if (!room || !isPlainObject(msg.patch)) return;
                if (msg.resetEntries) {
                    room.entries = {};
                }
                safeAssign(room.state, msg.patch, ['code']);
                room.state.code = room.code;
                if (!isPlainObject(room.state.players)) room.state.players = {};
                if (!Array.isArray(room.state.playerOrder)) room.state.playerOrder = [];
                broadcastGpState(room);
                break;
            }

            case 'gp_entry': {
                if (!client.gpRoomCode || !isPlainObject(msg.entry)) return;
                const room = gpRooms.get(client.gpRoomCode);
                if (!room) return;
                const e = msg.entry;
                const ownerId = sanitizeString(e.bookOwnerId, '', 64);
                const step = Number(e.step);
                if (!ownerId || !Number.isInteger(step) || step < 0 || step > 100) return;

                const key = `${ownerId}_${step}`;
                if (FORBIDDEN_KEYS.has(key)) return;
                room.entries[key] = e;

                if (typeof msg.markSubmittedUid === 'string' && msg.markSubmittedUid.trim()) {
                    const set = new Set(Array.isArray(room.state.submittedUids) ? room.state.submittedUids : []);
                    set.add(msg.markSubmittedUid.trim());
                    room.state.submittedUids = Array.from(set);
                }
                broadcastGpState(room);
                break;
            }

            case 'gp_leave':
                removeClientFromGpRoom(client);
                break;

            // ---------------- GARTIC.IO ----------------
            case 'gio_create': {
                removeClientFromGioRoom(client);
                const code = generateRoomCode(gioRooms, 5);
                const nick = sanitizeString(msg.name, 'Artist', 16);
                const avatar = sanitizeString(msg.avatar, '🦊', 16);
                const theme = sanitizeString(msg.theme, 'general', 20);
                const rawGoal = Number(msg.goalScore);
                const goalScore = Number.isFinite(rawGoal) && rawGoal > 0 ? Math.min(Math.round(rawGoal), 1000) : 120;

                const roomState = {
                    code,
                    hostId: client.id,
                    theme,
                    goalScore,
                    status: 'waiting',
                    roundNumber: 0,
                    drawerId: client.id,
                    wordChoices: [],
                    currentWord: '',
                    revealedIndices: [],
                    turnStartTime: Date.now(),
                    turnDuration: 80,
                    guessedPlayerIds: [],
                    strokeEpoch: 1,
                    players: {
                        [client.id]: {
                            uid: client.id,
                            name: nick,
                            avatar,
                            score: 0,
                            isBot: false,
                            joinedAt: Date.now()
                        }
                    }
                };
                const room = { code, state: roomState, strokes: [], members: new Map() };
                room.members.set(client.id, { ws });
                gioRooms.set(code, room);
                client.gioRoomCode = code;
                broadcastGioState(room);
                broadcastToMapMembers(room.members, {
                    type: 'gio_chat',
                    msg: { sender: 'System', text: `${avatar} ${nick} created room ${code}!`, kind: 'system', ts: Date.now() }
                });
                break;
            }

            case 'gio_join': {
                const code = sanitizeString(msg.code, '', 6).toUpperCase();
                const room = gioRooms.get(code);
                if (!room) {
                    sendJson(ws, { type: 'gio_error', message: `Room "${code}" was not found!` });
                    return;
                }
                if (!isPlainObject(room.state.players)) room.state.players = {};
                const alreadyInTarget = client.gioRoomCode === code && Boolean(room.state.players[client.id]);
                if (Object.keys(room.state.players).length >= MAX_ROOM_SIZE && !alreadyInTarget) {
                    sendJson(ws, { type: 'gio_error', message: 'Room is full (12/12)!' });
                    return;
                }
                if (!alreadyInTarget) {
                    removeClientFromGioRoom(client);
                }
                const nick = sanitizeString(msg.name, 'Guesser', 16);
                const avatar = sanitizeString(msg.avatar, '🐼', 16);
                room.state.players[client.id] = {
                    uid: client.id,
                    name: nick,
                    avatar,
                    score: room.state.players[client.id]?.score || 0,
                    isBot: false,
                    joinedAt: room.state.players[client.id]?.joinedAt || Date.now()
                };
                room.members.set(client.id, { ws });
                client.gioRoomCode = code;
                broadcastGioState(room);
                if (room.strokes.length > 0) {
                    sendJson(ws, { type: 'gio_strokes_batch', strokes: room.strokes });
                }
                if (!alreadyInTarget) {
                    broadcastToMapMembers(room.members, {
                        type: 'gio_chat',
                        msg: { sender: 'System', text: `${avatar} ${nick} joined the room!`, kind: 'system', ts: Date.now() }
                    });
                }
                break;
            }

            case 'gio_update': {
                if (!client.gioRoomCode) return;
                const room = gioRooms.get(client.gioRoomCode);
                if (!room || !isPlainObject(msg.patch)) return;
                if (msg.patch.strokeEpoch !== undefined && msg.patch.strokeEpoch !== room.state.strokeEpoch) {
                    room.strokes = [];
                }
                safeAssign(room.state, msg.patch, ['code']);
                room.state.code = room.code;
                if (!isPlainObject(room.state.players)) room.state.players = {};
                broadcastGioState(room);
                break;
            }

            case 'gio_stroke': {
                if (!client.gioRoomCode || !isPlainObject(msg.action)) return;
                const room = gioRooms.get(client.gioRoomCode);
                if (!room) return;
                const action = { ...msg.action, epoch: room.state.strokeEpoch || 1, ts: Date.now() };
                if (action.type === 'clear') {
                    room.strokes = [action];
                } else if (room.strokes.length < MAX_GIO_STROKES) {
                    room.strokes.push(action);
                }
                broadcastToMapMembers(room.members, { type: 'gio_stroke', action }, client.id);
                break;
            }

            case 'gio_chat': {
                if (!client.gioRoomCode || !isPlainObject(msg.msg)) return;
                const room = gioRooms.get(client.gioRoomCode);
                if (!room) return;
                const cleanText = sanitizeString(msg.msg.text, '', 80);
                if (!cleanText) return;
                const cleanMsg = {
                    sender: sanitizeString(msg.msg.sender, 'Player', 18),
                    senderId: client.id,
                    text: cleanText,
                    kind: sanitizeString(msg.msg.kind, 'chat', 16),
                    ts: Date.now()
                };
                broadcastToMapMembers(room.members, { type: 'gio_chat', msg: cleanMsg });
                break;
            }

            case 'gio_leave':
                removeClientFromGioRoom(client);
                break;

            // ---------------- TABLETOP ARCADE ----------------
            case 'ta_create': {
                if (!isPlainObject(msg.room)) {
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: 'Invalid room payload.' });
                    return;
                }
                const requestedCode = sanitizeString(msg.room.code, '', 6).toUpperCase().replace(/[^A-Z0-9]/g, '');
                const code = requestedCode.length >= 4 ? requestedCode : generateRoomCode(taRooms, 6);
                const hostId = sanitizeString(msg.room.hostId || msg.playerId, client.id, 64);

                const existing = taRooms.get(code);
                if (existing && !existing.room?.deleted) {
                    if (existing.room.hostId !== hostId) {
                        sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: `Room "${code}" already exists. Try again.` });
                        return;
                    }
                    if (client.taRoomCode && client.taRoomCode !== code) {
                        detachClientFromTaRoom(client);
                    }
                    existing.members.set(client.id, { ws, playerId: hostId });
                    client.taRoomCode = code;
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_room_created', room: existing.room });
                    return;
                }

                if (client.taRoomCode && client.taRoomCode !== code) {
                    detachClientFromTaRoom(client);
                }

                const room = cloneValue(msg.room);
                room.code = code;
                room.hostId = hostId;
                room.guestId = room.guestId || null;
                room.deleted = false;
                room.players = isPlainObject(room.players) ? room.players : {};
                if (!isPlainObject(room.players.p1)) {
                    room.players.p1 = { name: sanitizeString(msg.name, 'Player 1', 18), lastSeen: Date.now() };
                }
                if (room.players.p2 === undefined) {
                    room.players.p2 = null;
                }
                room.version = Math.max(1, Number.isFinite(Number(room.version)) ? Number(room.version) : 1);
                room.updatedAt = Date.now();

                const entry = { code, room, members: new Map() };
                entry.members.set(client.id, { ws, playerId: hostId });
                taRooms.set(code, entry);
                client.taRoomCode = code;
                sendJson(ws, { reqId: msg.reqId, type: 'ta_room_created', room: entry.room });
                break;
            }

            case 'ta_join':
            case 'ta_rejoin': {
                const pId = sanitizeString(msg.playerId, '', 64);
                if (!pId) {
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: 'Missing player ID.' });
                    return;
                }
                const code = sanitizeString(msg.roomCode || msg.code, '', 6).toUpperCase();
                const entry = taRooms.get(code);
                if (!entry || entry.room?.deleted) {
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: `Room "${code}" not found.` });
                    return;
                }
                const r = entry.room;
                if (!isPlainObject(r.players)) r.players = {};
                let slot = 0;
                const pName = sanitizeString(msg.name, '', 18);
                if (r.hostId === pId) {
                    slot = 1;
                    r.players.p1 = {
                        ...(isPlainObject(r.players.p1) ? r.players.p1 : {}),
                        name: pName || r.players.p1?.name || 'Player 1',
                        lastSeen: Date.now()
                    };
                } else if (r.guestId === pId) {
                    slot = 2;
                    r.players.p2 = {
                        ...(isPlainObject(r.players.p2) ? r.players.p2 : {}),
                        name: pName || r.players.p2?.name || 'Player 2',
                        lastSeen: Date.now()
                    };
                } else if (!r.guestId) {
                    slot = 2;
                    r.guestId = pId;
                    r.players.p2 = { name: pName || 'Player 2', lastSeen: Date.now() };
                } else {
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: 'Room is full (2/2 players).' });
                    return;
                }
                if (client.taRoomCode && client.taRoomCode !== code) {
                    detachClientFromTaRoom(client);
                }
                r.version = (Number.isFinite(r.version) ? r.version : 0) + 1;
                r.updatedAt = Date.now();
                entry.members.set(client.id, { ws, playerId: pId });
                client.taRoomCode = code;
                sendJson(ws, { reqId: msg.reqId, type: 'ta_room_joined', room: r, slot });
                broadcastTaState(entry);
                break;
            }

            case 'ta_update': {
                const code = sanitizeString(msg.roomCode || msg.code, client.taRoomCode || '', 6).toUpperCase();
                const entry = taRooms.get(code);
                if (!entry || entry.room?.deleted) {
                    if (msg.reqId !== undefined) {
                        sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: `Room "${code}" not found.` });
                    }
                    return;
                }
                const member = entry.members.get(client.id);
                if (!member) {
                    if (msg.reqId !== undefined) {
                        sendJson(ws, { reqId: msg.reqId, type: 'ta_error', message: 'You are not in this room.' });
                    }
                    return;
                }
                if (!isPlainObject(msg.patch)) return;

                if (typeof msg.baseVersion === 'number' && Number.isFinite(msg.baseVersion) && entry.room.version !== msg.baseVersion) {
                    if (msg.reqId !== undefined) {
                        sendJson(ws, { reqId: msg.reqId, type: 'ta_version_conflict', room: entry.room });
                    }
                    return;
                }

                entry.room = applySafeTaPatch(entry.room, msg.patch, member.playerId);
                if (msg.reqId !== undefined) {
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_room_updated', room: entry.room });
                }
                broadcastTaState(entry);
                break;
            }

            case 'ta_leave': {
                const code = sanitizeString(msg.roomCode || msg.code, client.taRoomCode || '', 6).toUpperCase();
                const entry = taRooms.get(code);
                if (entry) {
                    const member = entry.members.get(client.id);
                    if (member) {
                        entry.members.delete(client.id);
                        if (!isPlainObject(entry.room.players)) entry.room.players = {};
                        const leavingPlayerId = member.playerId || sanitizeString(msg.playerId, '', 64);
                        if (entry.room.guestId === leavingPlayerId) {
                            entry.room.guestId = null;
                            entry.room.players.p2 = null;
                        } else if (entry.room.hostId === leavingPlayerId) {
                            entry.room.deleted = true;
                        }
                        entry.room.version = (Number.isFinite(entry.room.version) ? entry.room.version : 0) + 1;
                        entry.room.updatedAt = Date.now();
                        broadcastTaState(entry);
                        if (entry.members.size === 0 && entry.room.deleted) {
                            taRooms.delete(code);
                        }
                    }
                }
                if (client.taRoomCode === code) {
                    client.taRoomCode = null;
                }
                if (msg.reqId !== undefined) {
                    sendJson(ws, { reqId: msg.reqId, type: 'ta_left', roomCode: code });
                }
                break;
            }

            // ---------------- WORD BOMB ----------------
            case 'wb_create': {
                removeClientFromWbRoom(client, false);
                const code = generateRoomCode(wbRooms, 5);
                const name = sanitizeString(msg.name, 'Player', 16);
                const avatar = sanitizeString(msg.avatar, '💣', 16);
                const sessionId = sanitizeWbSessionId(msg.sessionId);

                const room = {
                    code,
                    hostId: client.id,
                    status: 'lobby',
                    settings: {
                        lives: 3,
                        turnDuration: 10,
                        difficulty: 'normal',
                        dictMode: 'hybrid',
                        bonusLetters: true
                    },
                    playerOrder: [client.id],
                    players: {
                        [client.id]: {
                            uid: client.id,
                            name,
                            avatar,
                            isBot: false,
                            connected: true,
                            lives: 3,
                            maxLives: 3,
                            alive: true,
                            spectator: false,
                            wordsSolved: 0,
                            wins: 0,
                            streak: 0,
                            bonusLetters: [],
                            lastWord: '',
                            lastInput: ''
                        }
                    },
                    members: new Map([[client.id, { ws, client }]]),
                    sessions: new Map(),
                    disconnectTimers: new Map(),
                    activePlayerId: null,
                    prompt: '',
                    turnStartTime: 0,
                    turnDeadline: 0,
                    turnDuration: 10,
                    roundNumber: 0,
                    turnCount: 0,
                    lastTurnIndex: -1,
                    usedSet: new Set(),
                    usedCount: 0,
                    recentWords: [],
                    winnerId: null,
                    validating: false,
                    exploding: false,
                    pausedRemainingMs: null,
                    extChecksThisTurn: 0,
                    eventSeq: 0,
                    lastEvent: null,
                    explodeTimer: null,
                    nextTurnTimer: null,
                    botThinkTimer: null,
                    botTypeInterval: null,
                    dictAbort: null
                };
                if (sessionId) room.sessions.set(sessionId, client.id);
                wbRooms.set(code, room);
                client.wbRoomCode = code;

                broadcastWbState(room);
                broadcastWbSystemChat(room, `${avatar} ${name} created room ${code}!`);
                break;
            }

            case 'wb_join': {
                const code = sanitizeString(msg.code, '', 6).toUpperCase().replace(/[^A-Z0-9]/g, '');
                const room = wbRooms.get(code);
                if (!room) {
                    sendJson(ws, { type: 'wb_error', message: `Room "${code}" not found.` });
                    return;
                }

                const name = sanitizeString(msg.name, 'Player', 16);
                const avatar = sanitizeString(msg.avatar, '💣', 16);
                const sessionId = sanitizeWbSessionId(msg.sessionId);

                // Reconnect / session restore path
                const existingUid =
                    (sessionId && room.sessions.get(sessionId)) ||
                    (room.players[client.id] && !room.players[client.id].isBot ? client.id : null);

                if (existingUid && room.players[existingUid] && !room.players[existingUid].isBot) {
                    const graceTimer = room.disconnectTimers.get(existingUid);
                    if (graceTimer) {
                        clearTimeout(graceTimer);
                        room.disconnectTimers.delete(existingUid);
                    }
                    if (client.wbRoomCode && client.wbRoomCode !== code) {
                        removeClientFromWbRoom(client, false);
                    }

                    const wasDisconnected = room.players[existingUid].connected === false;
                    if (existingUid !== client.id) {
                        const oldMember = room.members.get(existingUid);
                        if (oldMember) {
                            if (oldMember.client) oldMember.client.wbRoomCode = null;
                            room.members.delete(existingUid);
                            if (oldMember.ws && oldMember.ws !== ws) {
                                try { oldMember.ws.close(); } catch (_err) {}
                            }
                        }

                        const prevPlayer = room.players[existingUid];
                        delete room.players[existingUid];
                        prevPlayer.uid = client.id;
                        prevPlayer.name = name;
                        prevPlayer.avatar = avatar;
                        prevPlayer.connected = true;
                        room.players[client.id] = prevPlayer;

                        room.playerOrder = room.playerOrder.map(id => (id === existingUid ? client.id : id));
                        if (room.hostId === existingUid) room.hostId = client.id;
                        if (room.activePlayerId === existingUid) room.activePlayerId = client.id;
                        if (room.winnerId === existingUid) room.winnerId = client.id;
                    } else {
                        room.players[client.id].name = name;
                        room.players[client.id].avatar = avatar;
                        room.players[client.id].connected = true;
                    }

                    room.members.set(client.id, { ws, client });
                    if (sessionId) room.sessions.set(sessionId, client.id);
                    client.wbRoomCode = code;

                    broadcastWbState(room);
                    if (wasDisconnected) {
                        broadcastWbSystemChat(room, `${avatar} ${name} reconnected!`);
                    }
                    break;
                }

                // New player joining
                if (room.playerOrder.length >= MAX_ROOM_SIZE) {
                    sendJson(ws, { type: 'wb_error', message: 'Room is full (12/12)!' });
                    return;
                }
                if (client.wbRoomCode && client.wbRoomCode !== code) {
                    removeClientFromWbRoom(client, false);
                }

                const joinAsSpectator = room.status !== 'lobby';
                room.players[client.id] = {
                    uid: client.id,
                    name,
                    avatar,
                    isBot: false,
                    connected: true,
                    lives: joinAsSpectator ? 0 : room.settings.lives,
                    maxLives: room.settings.lives,
                    alive: !joinAsSpectator,
                    spectator: joinAsSpectator,
                    wordsSolved: 0,
                    wins: 0,
                    streak: 0,
                    bonusLetters: [],
                    lastWord: '',
                    lastInput: ''
                };
                room.playerOrder.push(client.id);
                room.members.set(client.id, { ws, client });
                if (sessionId) room.sessions.set(sessionId, client.id);
                client.wbRoomCode = code;

                broadcastWbState(room);
                broadcastWbSystemChat(
                    room,
                    joinAsSpectator
                        ? `${avatar} ${name} joined as a spectator.`
                        : `${avatar} ${name} joined the room!`
                );
                break;
            }

            case 'wb_leave':
                removeClientFromWbRoom(client, false);
                break;

            case 'wb_add_bot': {
                if (!client.wbRoomCode) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room || room.hostId !== client.id || room.status !== 'lobby') return;
                if (room.playerOrder.length >= MAX_ROOM_SIZE) return;

                const usedNames = new Set(Object.values(room.players).map(p => p.name));
                const pick = WB_BOT_ROSTER.find(b => !usedNames.has(b.name)) || {
                    name: `Bot ${room.playerOrder.length}`,
                    avatar: '🤖'
                };
                const botId = `bot_${crypto.randomBytes(4).toString('hex')}`;
                room.players[botId] = {
                    uid: botId,
                    name: pick.name,
                    avatar: pick.avatar,
                    isBot: true,
                    connected: true,
                    lives: room.settings.lives,
                    maxLives: room.settings.lives,
                    alive: true,
                    spectator: false,
                    wordsSolved: 0,
                    wins: 0,
                    streak: 0,
                    bonusLetters: [],
                    lastWord: '',
                    lastInput: ''
                };
                room.playerOrder.push(botId);
                broadcastWbState(room);
                break;
            }

            case 'wb_remove_bot': {
                if (!client.wbRoomCode || typeof msg.botId !== 'string') return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room || room.hostId !== client.id || room.status !== 'lobby') return;
                const target = room.players[msg.botId];
                if (!target || !target.isBot) return;

                delete room.players[msg.botId];
                room.playerOrder = room.playerOrder.filter(id => id !== msg.botId);
                broadcastWbState(room);
                break;
            }

            case 'wb_settings': {
                if (!client.wbRoomCode || !isPlainObject(msg.patch)) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room || room.hostId !== client.id || room.status !== 'lobby') return;

                room.settings = normalizeWbSettings(room.settings, msg.patch);
                for (const p of Object.values(room.players)) {
                    p.lives = room.settings.lives;
                    p.maxLives = room.settings.lives;
                }
                broadcastWbState(room);
                break;
            }

            case 'wb_start': {
                if (!client.wbRoomCode) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room || room.hostId !== client.id) return;
                if (room.status !== 'lobby' && room.status !== 'finished') return;
                if (room.playerOrder.length < 2) {
                    sendJson(ws, { type: 'wb_error', message: 'Need at least 2 players (or add a bot) to start.' });
                    return;
                }

                clearWbTimers(room);
                room.usedSet = new Set();
                room.usedCount = 0;
                room.recentWords = [];
                room.status = 'playing';
                room.winnerId = null;
                room.turnCount = 0;
                room.roundNumber = 1;
                room.lastTurnIndex = -1;
                room.prompt = '';
                room.validating = false;
                room.exploding = false;
                room.pausedRemainingMs = null;
                room.extChecksThisTurn = 0;

                for (const p of Object.values(room.players)) {
                    p.lives = room.settings.lives;
                    p.maxLives = room.settings.lives;
                    p.alive = true;
                    p.spectator = false;
                    p.wordsSolved = 0;
                    p.streak = 0;
                    p.bonusLetters = [];
                    p.lastWord = '';
                    p.lastInput = '';
                }

                room.lastEvent = { id: wbNextEventId(room), type: 'started' };
                broadcastWbSystemChat(room, '💣 Match started! Type fast!');
                wbNextTurn(room, null, true);
                break;
            }

            case 'wb_return_lobby': {
                if (!client.wbRoomCode) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room || room.hostId !== client.id) return;

                clearWbTimers(room);
                room.status = 'lobby';
                room.activePlayerId = null;
                room.prompt = '';
                room.winnerId = null;
                room.validating = false;
                room.exploding = false;
                room.pausedRemainingMs = null;
                room.turnStartTime = 0;
                room.turnDeadline = 0;
                room.roundNumber = 0;
                room.turnCount = 0;
                room.lastTurnIndex = -1;
                room.usedSet = new Set();
                room.usedCount = 0;
                room.recentWords = [];
                room.lastEvent = null;

                for (const p of Object.values(room.players)) {
                    p.lives = room.settings.lives;
                    p.maxLives = room.settings.lives;
                    p.alive = true;
                    p.spectator = false;
                    p.wordsSolved = 0;
                    p.streak = 0;
                    p.bonusLetters = [];
                    p.lastWord = '';
                    p.lastInput = '';
                }

                broadcastWbState(room);
                break;
            }

            case 'wb_typing': {
                if (!client.wbRoomCode) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (
                    !room ||
                    room.status !== 'playing' ||
                    room.activePlayerId !== client.id ||
                    room.validating ||
                    room.exploding
                ) {
                    return;
                }
                const clean = String(msg.text || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 32);
                const p = room.players[client.id];
                if (p) p.lastInput = clean;
                broadcastToMapMembers(
                    room.members,
                    { type: 'wb_typing', uid: client.id, text: clean },
                    client.id
                );
                break;
            }

            case 'wb_submit': {
                if (!client.wbRoomCode) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room) return;
                wbHandleSubmit(client, room, msg.word).catch((err) => {
                    console.error('Word Bomb submit error:', err.message);
                });
                break;
            }

            case 'wb_chat': {
                if (!client.wbRoomCode) return;
                const room = wbRooms.get(client.wbRoomCode);
                if (!room) return;
                const p = room.players[client.id];
                if (!p) return;

                const now = Date.now();
                if (now - client.lastWbChatTs < 250) return;
                const cleanText = sanitizeString(msg.text, '', 80);
                if (!cleanText) return;
                client.lastWbChatTs = now;

                broadcastToMapMembers(room.members, {
                    type: 'wb_chat',
                    msg: {
                        sender: `${p.avatar} ${p.name}`,
                        senderId: client.id,
                        text: cleanText,
                        kind: 'chat',
                        ts: now
                    }
                });
                break;
            }

            default:
                break;
        }
        } catch (err) {
            console.error(`WebSocket message error (${msg.type}):`, err.message);
        }
    });

    ws.on('close', () => cleanupClient(client));
    ws.on('error', () => cleanupClient(client));
});

// Active ping/pong liveness check to evict silently dropped connections
const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
        if (ws.isAlive === false) {
            ws.terminate();
            return;
        }
        ws.isAlive = false;
        if (ws.readyState === WebSocket.OPEN) {
            ws.ping();
        }
    });
}, 25000);
heartbeatInterval.unref();

// Periodic garbage collection for abandoned rooms so RAM stays clean
const roomGcInterval = setInterval(() => {
    const now = Date.now();
    for (const [code, entry] of taRooms.entries()) {
        if (entry.members.size === 0 && (entry.room?.deleted || (now - (entry.room?.updatedAt || 0)) > TA_ROOM_TTL_MS)) {
            taRooms.delete(code);
        }
    }
    for (const [code, room] of rooms.entries()) {
        if (room.members.size === 0) rooms.delete(code);
    }
    for (const [code, room] of gpRooms.entries()) {
        if (room.members.size === 0) gpRooms.delete(code);
    }
    for (const [code, room] of gioRooms.entries()) {
        if (room.members.size === 0) gioRooms.delete(code);
    }
    for (const [code, room] of wbRooms.entries()) {
        if (room.members.size === 0 && room.disconnectTimers.size === 0) {
            clearWbTimers(room);
            wbRooms.delete(code);
        }
    }
}, 10 * 60 * 1000);
roomGcInterval.unref();

wss.on('close', () => {
    clearInterval(heartbeatInterval);
    clearInterval(roomGcInterval);
});

server.on('error', (err) => {
    console.error('HTTP Server Listen Error:', err.message);
});

function shutdown() {
    clearInterval(heartbeatInterval);
    clearInterval(roomGcInterval);
    for (const room of wbRooms.values()) {
        clearWbTimers(room);
        clearWbDisconnectTimers(room);
    }
    wss.close(() => {
        server.close(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
    console.log(`🕹️  Multi-Game Arcade Server running on http://localhost:${PORT}`);
    console.log(`   • Arcade Hub:      http://localhost:${PORT}/`);
    console.log(`   • Crazy Cattle:    http://localhost:${PORT}/crazy-cattle`);
    console.log(`   • Gartic Phone:    http://localhost:${PORT}/gartic-phone`);
    console.log(`   • Gartic.io:       http://localhost:${PORT}/gartic-io`);
    console.log(`   • Tabletop Arcade: http://localhost:${PORT}/tabletop`);
    console.log(`   • Word Bomb:       http://localhost:${PORT}/word-bomb`);
});