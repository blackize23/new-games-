/** Every word of the interface. `en` defines the keys; `es` must cover all of them or the build fails. */
import type { Settings } from '../core/contracts';

/** Interface languages. */
export type Lang = Settings['lang'];

const en = {
  // Shared
  back: 'Back', on: 'On', off: 'Off', vs: 'VS',
  move: 'Move', select: 'Select', change: 'Change',

  // Splash
  press_start: 'Press any key', press_start_touch: 'Tap to start', press_start_pad: 'Press A', studio: 'Studios',

  // Title
  play_now: 'Play now', tournament: 'Tournament', versus: 'Local versus', training: 'Training', customization: 'Customization',
  settings: 'Settings', credits: 'Credits',
  ctx_play: 'Five kicks each. Then sudden death.',
  ctx_cup_new: '16 clubs, one cup', ctx_cup_new_sub: 'Four ties between you and the trophy.', ctx_cup_next: 'Next up: {rival}',
  ctx_versus: 'Two players, one screen', ctx_versus_sub: 'One shoots, one saves. Then swap.',
  ctx_training: 'Free practice', ctx_training_sub: 'Hit the targets. Keep the combo alive.', ctx_training_best: 'Best score',
  ctx_captain_sub: 'Your captain leads every club you pick.',
  ctx_settings: 'Your way', ctx_settings_sub: 'Sound, picture, language, controls.',
  ctx_credits_sub: 'Who made this, and with what.',
  wins: 'Wins', streak: 'Streak', titles: 'Cups',

  // Club select
  pick_club: 'Pick your club', pick_p1: 'Player 1, pick', pick_p2: 'Player 2, pick', pick_cup: 'Your cup club',
  rival: 'Rival', random: 'Random', difficulty: 'Difficulty', stadium: 'Stadium', kick_off: 'Kick off', start_cup: 'Start cup',
  rookie: 'Rookie', pro: 'Pro', legend: 'Legend',
  caldera: 'La Caldera', harbor: 'Harbor Yard', rooftop: 'Rooftop 11',
  shooting: 'Shooting', keeping: 'Keeping',
  power: 'Power', accuracy: 'Accuracy', curve: 'Curve', composure: 'Composure', reflexes: 'Reflexes', reach: 'Reach', reading: 'Reading', nerve: 'Nerve',

  // Versus explainer
  how_versus: 'You swap every kick', shooter: 'Shooter', keeper: 'Keeper',
  shoot_mouse: 'Mouse', shoot_touch: 'Bottom player', keep_keys: 'Keyboard or gamepad', keep_touch: 'Top player',
  shoot_1: 'Hold to run', shoot_2: 'Drag to aim', shoot_3: 'Release to strike',
  keep_1: 'Arrows pick the side', keep_2: 'Enter or A to dive', keep_1_touch: 'Watch the hips', keep_2_touch: 'Tap a zone to dive',

  // HUD
  kick_of: 'Kick {n} of {total}', sudden_death: 'Sudden death',
  you_shoot: 'You shoot', you_save: 'You save', shoots: 'Shoots', saves_verb: 'Saves', watch: 'Rival shoots',
  score_wins: 'Score and win', miss_loses: 'Miss and lose', both_decides: 'This one decides it',
  save_wins: 'Save and win', concede_loses: 'Concede and lose',
  goal: 'Goal', saved: 'Saved', great_save: 'What a save', post: 'Off the post', wide: 'Wide', over: 'Over the bar', top_corner: 'Top corner',
  perfect: 'Perfect', good: 'Good', soft: 'Soft', overhit: 'Overhit',
  st_placed: 'Placed', st_power: 'Power', st_low: 'Low drive', st_high: 'High', st_panenka: 'Panenka',
  replay: 'Replay', kmh: 'km/h',
  hint_hold: 'Hold to start the run', hint_release: 'Release on lime', hint_dive: 'Tap where to dive', hint_dive_mouse: 'Click where to dive', hint_dive_keys: 'Arrows, then Enter to dive', hint_dive_pad: 'Stick, then A to dive',
  hint_hold_keys: 'Hold Enter to run', hint_hold_pad: 'Hold A to run', hint_panenka: 'Release now for a Panenka',
  hint_go_on: 'Hold to go on', hint_go_on_keys: 'Hold Enter to go on', hint_go_on_pad: 'Hold A to go on',
  lost_title: 'Picture lost', lost_text: 'The browser has taken the graphics away. The game is paused until they return.', lost_reload_text: 'The graphics are not coming back on their own. Reload: your cup, unlocks and settings are saved.', reload: 'Reload',
  pause: 'Pause', resume: 'Resume', restart: 'Restart', quit: 'Quit match', quit_training: 'Leave training',
  wins_match: 'win it', champions: 'Champions', cup_name: '11 Meters Cup',
  round_0: 'Last 16', round_1: 'Quarter-final', round_2: 'Semi-final', round_3: 'Final',
  high: 'High', low: 'Low', left: 'Left', centre: 'Centre', right: 'Right',

  // Training
  score: 'Score', combo: 'Combo', best: 'Best', practise_shoot: 'Shooting', practise_save: 'Keeping', with_keeper: 'Goalkeeper',
  lesson_still: 'Pick a side and dive', lesson_side: 'Wrong side, watch his hips', lesson_late: 'Too late', lesson_early: 'Too early',
  lesson_height: 'Right side, wrong height', lesson_spot: 'Right side, wrong spot', lesson_beaten: 'Well read, unstoppable', lesson_lucky: 'Lucky, it hit you', lesson_perfect: 'Perfect read',

  // Results
  victory: 'Victory', defeat: 'Defeat', full_time: 'Full time', champion_line: 'The cup is yours', eliminated_line: 'Out of the cup',
  rematch: 'Rematch', change_clubs: 'Change clubs', home: 'Main menu', continue_cup: 'Next round', see_cup: 'See the bracket', new_cup: 'New cup',
  s_perfect: 'Perfect strikes', s_saves: 'Saves', s_corners: 'Top corners', s_speed: 'Fastest shot',
  unlocked: 'Unlocked', on_streak: '{n} wins in a row',

  // Cup hub
  next_rival: 'Next rival', scout: 'Where they shoot', play_tie: 'Play', resume_tie: 'Resume {score}', abandon: 'Leave the cup', cup_out: 'Knocked out', cup_won: 'Champions',
  abandon_q: 'Leave the cup?', abandon_sub: 'This run and its bracket will be lost.', leave: 'Leave', stay: 'Stay',
  habit_chip: 'Chips when it matters', habit_feint: 'Feints a lot', habit_bold: 'Goes for the corners', habit_safe: 'Plays it safe',

  // Customization
  tab_face: 'Head', tab_gear: 'Gear', tab_player: 'Player',
  c_skin: 'Skin', c_face: 'Face', c_hair: 'Hair', c_hair_color: 'Hair colour', c_beard: 'Facial hair', c_boots: 'Boots', c_gloves: 'Gloves', c_head: 'Headwear', c_arms: 'Arms', c_band: 'Armband',
  c_club: 'Club kit', c_name: 'Name', c_number: 'Number', c_build: 'Build', c_foot: 'Strong foot', c_ball: 'Ball', c_title: 'Title', c_celebration: 'Celebration', c_height: 'Height',
  hair_bald: 'Shaved', hair_buzz: 'Buzz', hair_fade: 'Fade', hair_crop: 'Crop', hair_quiff: 'Quiff', hair_curly: 'Curls', hair_afro: 'Afro', hair_mohawk: 'Mohawk',
  hair_bun: 'Bun', hair_long: 'Long', hair_braids: 'Braids', hair_spiky: 'Spikes',
  beard_none: 'None', beard_stubble: 'Stubble', beard_goatee: 'Goatee', beard_beard: 'Beard', beard_moustache: 'Moustache',
  build_lean: 'Lean', build_athletic: 'Athletic', build_power: 'Power',
  x_none: 'None', x_headband: 'Headband', x_wristbands: 'Wristbands', x_longsleeves: 'Long sleeves', x_nosestrip: 'Nose strip',
  cel_kneeslide: 'Knee slide', cel_fistpump: 'Fist pump', cel_plane: 'Plane', cel_shush: 'Shush',
  foot_L: 'Left', foot_R: 'Right',

  // Settings
  g_sound: 'Sound', g_picture: 'Picture', g_game: 'Game',
  master: 'Master', music: 'Music', sfx: 'Effects', crowd: 'Crowd', quality: 'Quality', dynres: 'Dynamic resolution', shake: 'Camera shake', reduced: 'Reduced motion',
  language: 'Language', foot: 'Strong foot', replays: 'Replays', assist: 'Aim assist', reset: 'Erase everything',
  q_auto: 'Auto', q_low: 'Low', q_medium: 'Medium', q_high: 'High', q_ultra: 'Ultra', lang_name: 'English',
  h_lang: 'Menus and commentary on screen.', h_foot: 'The boot your captain strikes with.', h_assist: 'Keeps your aim inside the posts.', h_replays: 'Slow motion of the best moments.',
  h_quality: 'Auto finds the best picture your device can hold.', h_dynres: 'Sharpness gives way before smoothness does.', h_shake: 'How hard the camera feels a strike.', h_reduced: 'Calmer cameras and transitions.',
  h_master: 'Everything at once.', h_music: 'Menus and big moments.', h_sfx: 'Boots, gloves, woodwork and net.', h_crowd: 'The stands and their songs.', h_reset: 'Back to the first whistle.',
  reset_q: 'Erase everything?', reset_sub: 'Settings, captain, cup and career go back to zero.', erase: 'Erase', keep: 'Keep it',

  // Credits
  made_by: 'Designed, built and played by', cr_direction: 'Direction', cr_play: 'Gameplay', cr_heroes: 'Characters', cr_arena: 'Stadiums', cr_sound: 'Sound', cr_interface: 'Interface',
  cr_open: 'Built with', cr_type: 'Typefaces', cr_type_line: 'Kanit (Cadson Demak), Barlow (Jeremy Tribby).', cr_open_line: 'three.js, GSAP, TypeScript, Vite, Blender.',
  cr_fiction: 'Every club, player and stadium in this game is invented.', cr_team: 'T33 Studios',
} as const;

/** Name of a text. */
export type Key = keyof typeof en;

const es: Record<Key, string> = {
  back: 'Volver', on: 'Sí', off: 'No', vs: 'VS',
  move: 'Mover', select: 'Elegir', change: 'Cambiar',

  press_start: 'Pulsa una tecla', press_start_touch: 'Toca para empezar', press_start_pad: 'Pulsa A', studio: 'Studios',

  play_now: 'Jugar ya', tournament: 'Torneo', versus: 'Versus local', training: 'Entrenar', customization: 'Tu capitán',
  settings: 'Ajustes', credits: 'Créditos',
  ctx_play: 'Cinco tiros cada uno. Luego, muerte súbita.',
  ctx_cup_new: '16 clubes, una copa', ctx_cup_new_sub: 'Cuatro eliminatorias hasta el trofeo.', ctx_cup_next: 'Próximo rival: {rival}',
  ctx_versus: 'Dos jugadores, una pantalla', ctx_versus_sub: 'Uno tira, otro para. Y se cambia.',
  ctx_training: 'Práctica libre', ctx_training_sub: 'Acierta a las dianas. No pierdas la racha.', ctx_training_best: 'Mejor marca',
  ctx_captain_sub: 'Tu capitán lidera el club que elijas.',
  ctx_settings: 'A tu manera', ctx_settings_sub: 'Sonido, imagen, idioma y controles.',
  ctx_credits_sub: 'Quién lo ha hecho, y con qué.',
  wins: 'Victorias', streak: 'Racha', titles: 'Copas',

  pick_club: 'Elige tu club', pick_p1: 'Jugador 1, elige', pick_p2: 'Jugador 2, elige', pick_cup: 'Tu club de copa',
  rival: 'Rival', random: 'Al azar', difficulty: 'Dificultad', stadium: 'Estadio', kick_off: 'A jugar', start_cup: 'A la copa',
  rookie: 'Novato', pro: 'Pro', legend: 'Leyenda',
  caldera: 'La Caldera', harbor: 'Harbor Yard', rooftop: 'Rooftop 11',
  shooting: 'Tiro', keeping: 'Portería',
  power: 'Potencia', accuracy: 'Precisión', curve: 'Efecto', composure: 'Temple', reflexes: 'Reflejos', reach: 'Alcance', reading: 'Lectura', nerve: 'Temple',

  how_versus: 'Cambiáis en cada tiro', shooter: 'Tirador', keeper: 'Portero',
  shoot_mouse: 'Ratón', shoot_touch: 'Jugador de abajo', keep_keys: 'Teclado o mando', keep_touch: 'Jugador de arriba',
  shoot_1: 'Mantén para correr', shoot_2: 'Arrastra para apuntar', shoot_3: 'Suelta para chutar',
  keep_1: 'Flechas para el lado', keep_2: 'Intro o A para volar', keep_1_touch: 'Mírale la cadera', keep_2_touch: 'Toca una zona y vuela',

  kick_of: 'Tiro {n} de {total}', sudden_death: 'Muerte súbita',
  you_shoot: 'Tiras tú', you_save: 'Paras tú', shoots: 'Tira', saves_verb: 'Para', watch: 'Tira el rival',
  score_wins: 'Marca y ganas', miss_loses: 'Falla y pierdes', both_decides: 'Este lo decide todo',
  save_wins: 'Para y ganas', concede_loses: 'Si entra, pierdes',
  goal: 'Gol', saved: 'Parada', great_save: 'Paradón', post: 'Al palo', wide: 'Fuera', over: 'Por encima', top_corner: 'Por la escuadra',
  perfect: 'Perfecto', good: 'Bien', soft: 'Flojo', overhit: 'Pasado',
  st_placed: 'Colocado', st_power: 'Potente', st_low: 'Raso', st_high: 'Alto', st_panenka: 'Panenka',
  replay: 'Repetición', kmh: 'km/h',
  hint_hold: 'Mantén para tomar carrera', hint_release: 'Suelta en la zona lima', hint_dive: 'Toca dónde lanzarte', hint_dive_mouse: 'Haz clic donde quieras volar', hint_dive_keys: 'Flechas, e Intro para volar', hint_dive_pad: 'Stick, y A para volar',
  hint_hold_keys: 'Mantén Intro para correr', hint_hold_pad: 'Mantén A para correr', hint_panenka: 'Suelta ahora: Panenka',
  hint_go_on: 'Mantén para seguir', hint_go_on_keys: 'Mantén Intro para seguir', hint_go_on_pad: 'Mantén A para seguir',
  lost_title: 'Sin imagen', lost_text: 'El navegador ha retirado los gráficos. El juego espera en pausa a que vuelvan.', lost_reload_text: 'Los gráficos no vuelven solos. Recarga: tu copa, tus desbloqueos y tus ajustes están guardados.', reload: 'Recargar',
  pause: 'Pausa', resume: 'Seguir', restart: 'Reiniciar', quit: 'Dejar el partido', quit_training: 'Dejar de entrenar',
  wins_match: 'gana', champions: 'Campeones', cup_name: 'Copa 11 Meters',
  round_0: 'Octavos', round_1: 'Cuartos', round_2: 'Semifinal', round_3: 'Final',
  high: 'Alto', low: 'Raso', left: 'Izquierda', centre: 'Centro', right: 'Derecha',

  score: 'Puntos', combo: 'Racha', best: 'Récord', practise_shoot: 'Tirar', practise_save: 'Parar', with_keeper: 'Portero',
  lesson_still: 'Elige un lado y vuela', lesson_side: 'Otro lado, mira su cadera', lesson_late: 'Demasiado tarde', lesson_early: 'Demasiado pronto',
  lesson_height: 'Buen lado, mala altura', lesson_spot: 'Buen lado, mal sitio', lesson_beaten: 'Bien leído, imparable', lesson_lucky: 'Suerte, te dio a ti', lesson_perfect: 'Lectura perfecta',

  victory: 'Victoria', defeat: 'Derrota', full_time: 'Final', champion_line: 'La copa es tuya', eliminated_line: 'Fuera de la copa',
  rematch: 'Revancha', change_clubs: 'Cambiar clubes', home: 'Menú principal', continue_cup: 'Siguiente ronda', see_cup: 'Ver el cuadro', new_cup: 'Otra copa',
  s_perfect: 'Tiros perfectos', s_saves: 'Paradas', s_corners: 'Escuadras', s_speed: 'Tiro más rápido',
  unlocked: 'Desbloqueado', on_streak: '{n} victorias seguidas',

  next_rival: 'Próximo rival', scout: 'Dónde tiran', play_tie: 'Jugar', resume_tie: 'Seguir {score}', abandon: 'Dejar la copa', cup_out: 'Eliminado', cup_won: 'Campeones',
  abandon_q: '¿Dejar la copa?', abandon_sub: 'Perderás este cuadro y todo lo avanzado.', leave: 'Dejarla', stay: 'Seguir',
  habit_chip: 'Pica cuando más duele', habit_feint: 'Amaga mucho', habit_bold: 'Busca las esquinas', habit_safe: 'No arriesga',

  tab_face: 'Cabeza', tab_gear: 'Equipo', tab_player: 'Jugador',
  c_skin: 'Piel', c_face: 'Cara', c_hair: 'Pelo', c_hair_color: 'Color de pelo', c_beard: 'Barba', c_boots: 'Botas', c_gloves: 'Guantes', c_head: 'En la cabeza', c_arms: 'Brazos', c_band: 'Brazalete',
  c_club: 'Camiseta', c_name: 'Nombre', c_number: 'Dorsal', c_build: 'Físico', c_foot: 'Pie bueno', c_ball: 'Balón', c_title: 'Título', c_celebration: 'Celebración', c_height: 'Altura',
  hair_bald: 'Rapado', hair_buzz: 'Al uno', hair_fade: 'Degradado', hair_crop: 'Corto', hair_quiff: 'Tupé', hair_curly: 'Rizos', hair_afro: 'Afro', hair_mohawk: 'Cresta',
  hair_bun: 'Moño', hair_long: 'Largo', hair_braids: 'Trenzas', hair_spiky: 'Pinchos',
  beard_none: 'Sin barba', beard_stubble: 'De tres días', beard_goatee: 'Perilla', beard_beard: 'Barba', beard_moustache: 'Bigote',
  build_lean: 'Ligero', build_athletic: 'Atlético', build_power: 'Fuerte',
  x_none: 'Nada', x_headband: 'Cinta', x_wristbands: 'Muñequeras', x_longsleeves: 'Manga larga', x_nosestrip: 'Tira nasal',
  cel_kneeslide: 'De rodillas', cel_fistpump: 'Puño al aire', cel_plane: 'Avión', cel_shush: 'Silencio',
  foot_L: 'Izquierdo', foot_R: 'Derecho',

  g_sound: 'Sonido', g_picture: 'Imagen', g_game: 'Juego',
  master: 'General', music: 'Música', sfx: 'Efectos', crowd: 'Grada', quality: 'Calidad', dynres: 'Resolución dinámica', shake: 'Vibración de cámara', reduced: 'Menos movimiento',
  language: 'Idioma', foot: 'Pie bueno', replays: 'Repeticiones', assist: 'Ayuda al apuntar', reset: 'Borrar todo',
  q_auto: 'Auto', q_low: 'Baja', q_medium: 'Media', q_high: 'Alta', q_ultra: 'Ultra', lang_name: 'Español',
  h_lang: 'Menús y rótulos en pantalla.', h_foot: 'La bota con la que chuta tu capitán.', h_assist: 'Mantiene tu puntería entre los palos.', h_replays: 'Las mejores jugadas, a cámara lenta.',
  h_quality: 'Auto busca la mejor imagen que aguanta tu equipo.', h_dynres: 'Antes de perder fluidez, pierde nitidez.', h_shake: 'Cuánto nota la cámara cada chut.', h_reduced: 'Cámaras y transiciones más tranquilas.',
  h_master: 'Todo a la vez.', h_music: 'Menús y grandes momentos.', h_sfx: 'Botas, guantes, palos y red.', h_crowd: 'La grada y sus cánticos.', h_reset: 'De vuelta al primer silbato.',
  reset_q: '¿Borrar todo?', reset_sub: 'Ajustes, capitán, copa y carrera vuelven a cero.', erase: 'Borrar', keep: 'Conservar',

  made_by: 'Diseñado, hecho y jugado por', cr_direction: 'Dirección', cr_play: 'Jugabilidad', cr_heroes: 'Personajes', cr_arena: 'Estadios', cr_sound: 'Sonido', cr_interface: 'Interfaz',
  cr_open: 'Hecho con', cr_type: 'Tipografías', cr_type_line: 'Kanit (Cadson Demak), Barlow (Jeremy Tribby).', cr_open_line: 'three.js, GSAP, TypeScript, Vite, Blender.',
  cr_fiction: 'Todos los clubes, jugadores y estadios de este juego son inventados.', cr_team: 'T33 Studios',
};

/** Both dictionaries, by language. */
export const DICTIONARY: Readonly<Record<Lang, Readonly<Record<Key, string>>>> = { en, es };

/** Looks up a text and fills its `{gaps}`. */
export type Translate = (key: Key, vars?: Readonly<Record<string, string | number>>) => string;

/** Translator that follows a live language source. */
export function createTranslate(lang: () => Lang): Translate {
  return (key, vars) => {
    const text = DICTIONARY[lang()][key];
    return vars ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? '')) : text;
  };
}
