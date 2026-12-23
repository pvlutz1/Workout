// The curated starting library (SPEC.md section 4). Edit this list, then run
// `node tools/build-library.mjs`.
//
// `from` names the movement in the source whose text and muscles are used.
// `fix` corrects that text. Movements without `from` have our own text, either
// because the source lacks them or because it describes a different variation.

// Raise this when the list changes, or phones that already have the library
// won't pick up the change.
export const LIBRARY_DATE = '2026-12-23T00:00:00.000Z';

const KETTLEBELL = ['kettlebell'];
const BODYWEIGHT = ['bodyweight'];
const BAR = ['pull-up-bar'];
const BAND = ['band'];

export const LIBRARY_LIST = [
  // Kettlebell, beginner
  { name: 'Goblet Squat', level: 'beginner', equipment: KETTLEBELL, side: 'both', from: 'Goblet Squat', fix: [[', and repeat for 10-20 repetitions', '']] },
  {
    name: 'Two-Hand Swing', level: 'beginner', equipment: KETTLEBELL, side: 'both',
    muscles: ['glutes', 'hamstrings', 'lower back', 'abdominals', 'shoulders'],
    instructions: [
      'Stand with your feet a little wider than your shoulders and the kettlebell on the floor about a foot in front of you.',
      'Push your hips back, keep your back flat and take the handle with both hands.',
      'Hike the bell back between your legs, high on your thighs.',
      'Drive your hips forward to stand tall. Let the bell float to about chest height with loose arms. Your hips lift it, not your shoulders.',
      'As the bell falls, wait, then push your hips back and let it swing between your legs for the next rep.',
    ],
  },
  {
    name: 'Kettlebell Deadlift', level: 'beginner', equipment: KETTLEBELL, side: 'both',
    muscles: ['glutes', 'hamstrings', 'quadriceps', 'lower back'],
    instructions: [
      'Stand with your feet hip-width apart and the kettlebell on the floor between your ankles.',
      'Push your hips back and bend your knees until you can hold the handle with both hands. Keep your back flat.',
      'Press your feet into the floor and stand up tall, keeping the bell close to you.',
      'Push your hips back again and lower the bell to the same spot.',
    ],
  },
  {
    name: 'Kettlebell Romanian Deadlift', level: 'beginner', equipment: KETTLEBELL, side: 'both',
    muscles: ['hamstrings', 'glutes', 'lower back'],
    instructions: [
      'Stand tall with your feet hip-width apart, holding one or two kettlebells in front of your thighs.',
      'With your knees slightly bent, push your hips back and slide the weight down close to your legs. Keep your back flat.',
      'Stop when you feel a stretch in the back of your thighs, usually around mid-shin. The weight does not touch the floor.',
      'Drive your hips forward to stand tall again.',
    ],
  },
  { name: 'Kettlebell Halo', level: 'beginner', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell Halo', fix: [['Complete the prescribed number of circles', 'Do all your circles']] },
  { name: 'Alternating Floor Press', level: 'beginner', equipment: KETTLEBELL, side: 'alternating', from: 'Alternating Floor Press' },
  { name: 'One-Arm Kettlebell Floor Press', level: 'beginner', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Floor Press' },
  { name: 'One-Arm Kettlebell Row', level: 'beginner', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Row' },
  { name: 'Two-Arm Kettlebell Row', level: 'beginner', equipment: KETTLEBELL, side: 'both', from: 'Two-Arm Kettlebell Row' },
  {
    name: 'Kettlebell Curl', level: 'beginner', equipment: KETTLEBELL, side: 'both',
    muscles: ['biceps', 'forearms'],
    instructions: [
      'Stand tall with a kettlebell in each hand, or hold one bell by the sides of its handle with both hands.',
      'Keep your elbows by your ribs and curl the weight to your shoulders without leaning back.',
      'Lower it slowly until your arms are straight.',
    ],
  },
  { name: 'Kettlebell Overhead Triceps Extension', level: 'beginner', equipment: KETTLEBELL, side: 'both', from: 'Kettlebell Overhead Triceps Extension' },
  {
    name: 'Suitcase Carry', level: 'beginner', equipment: KETTLEBELL, side: 'each',
    muscles: ['abdominals', 'forearms', 'traps', 'glutes'],
    instructions: [
      'Pick up one kettlebell with a flat back and hold it at your side like a suitcase.',
      'Stand tall with your shoulders level. Don\'t lean toward or away from the bell.',
      'Walk with short, steady steps for the distance or time you chose.',
      'Put the bell down with a flat back, then change hands.',
    ],
  },
  {
    name: "Farmer's Carry", level: 'beginner', equipment: KETTLEBELL, side: 'both',
    muscles: ['forearms', 'traps', 'abdominals', 'glutes'],
    instructions: [
      'Stand between two kettlebells and pick them up with a flat back.',
      'Stand tall with your shoulders down and your arms straight at your sides.',
      'Walk with short, steady steps for the distance or time you chose.',
      'Stop fully before you put the bells down.',
    ],
  },
  {
    name: 'Goblet Reverse Lunge', level: 'beginner', equipment: KETTLEBELL, side: 'alternating',
    muscles: ['quadriceps', 'glutes', 'hamstrings', 'abdominals'],
    instructions: [
      'Hold a kettlebell by the horns close to your chest and stand tall.',
      'Step back with one foot and lower until your back knee is just above the floor.',
      'Keep your chest up and most of your weight on your front foot.',
      'Push through your front foot to stand up, then change legs.',
    ],
  },

  // Kettlebell, intermediate
  { name: 'One-Arm Kettlebell Swing', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Swings' },
  {
    name: 'Kettlebell Curl to Press', level: 'intermediate', equipment: KETTLEBELL, side: 'both',
    muscles: ['shoulders', 'biceps', 'triceps', 'abdominals'],
    instructions: [
      'Stand tall with a kettlebell in each hand at your sides.',
      'Keep your elbows by your ribs and curl the bells to your shoulders.',
      'Squeeze your glutes and press the bells overhead until your arms are straight.',
      'Lower them to your shoulders, then slowly to your sides.',
    ],
  },
  {
    name: 'One-Arm Kettlebell Press', level: 'intermediate', equipment: KETTLEBELL, side: 'each',
    muscles: ['shoulders', 'triceps', 'abdominals'],
    instructions: [
      'Clean a kettlebell to your shoulder. Rest it on your forearm with your wrist straight and your elbow close to your ribs.',
      'Squeeze your glutes and brace your stomach.',
      'Press the bell overhead until your arm is straight and close to your ear. Don\'t lean back or use your legs.',
      'Lower it to your shoulder under control.',
    ],
  },
  {
    // The source has the bells finish behind the head, which strains the shoulders.
    name: 'Two-Arm Kettlebell Military Press', level: 'intermediate', equipment: KETTLEBELL, side: 'both',
    muscles: ['shoulders', 'triceps', 'abdominals'],
    instructions: [
      'Clean two kettlebells to your shoulders. Keep your wrists straight and your elbows close to your ribs.',
      'Stand with your feet hip-width apart and squeeze your glutes and stomach.',
      'Press both bells overhead until your arms are straight and close to your ears, without using your legs.',
      'Lower both bells to your shoulders under control.',
    ],
  },
  { name: 'Alternating Kettlebell Press', level: 'intermediate', equipment: KETTLEBELL, side: 'alternating', from: 'Alternating Kettlebell Press', fix: [['stationary .', 'still.']] },
  { name: 'Kettlebell Seated Press', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell Seated Press' },
  { name: 'Kettlebell Seesaw Press', level: 'intermediate', equipment: KETTLEBELL, side: 'alternating', from: 'Kettlebell Seesaw Press', fix: [['kettlebells two your', 'kettlebells to your']] },
  { name: 'Kettlebell Arnold Press', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell Arnold Press' },
  { name: 'One-Arm Kettlebell Push Press', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Push Press' },
  { name: 'Double Kettlebell Push Press', level: 'intermediate', equipment: KETTLEBELL, side: 'both', from: 'Double Kettlebell Push Press' },
  { name: 'One-Arm Kettlebell Clean', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Clean', fix: [['to your shoulders by', 'to your shoulder by']] },
  { name: 'Two-Arm Kettlebell Clean', level: 'intermediate', equipment: KETTLEBELL, side: 'both', from: 'Two-Arm Kettlebell Clean' },
  {
    name: 'Clean and Press', level: 'intermediate', equipment: KETTLEBELL, side: 'each',
    muscles: ['shoulders', 'glutes', 'hamstrings', 'triceps', 'traps'],
    instructions: [
      'Stand over a kettlebell, push your hips back and take the handle with one hand.',
      'Hike the bell back between your legs, then drive your hips forward and guide it close to your body up to your shoulder.',
      'Stop for a moment with your wrist straight and your elbow close to your ribs.',
      'Press the bell overhead until your arm is straight.',
      'Lower it to your shoulder, then let it swing back between your legs for the next rep.',
    ],
  },
  { name: 'Kettlebell Thruster', level: 'intermediate', equipment: KETTLEBELL, side: 'both', from: 'Kettlebell Thruster' },
  { name: 'Front Squat with Two Kettlebells', level: 'intermediate', equipment: KETTLEBELL, side: 'both', from: 'Front Squats With Two Kettlebells' },
  { name: 'Kettlebell Sumo High Pull', level: 'intermediate', equipment: KETTLEBELL, side: 'both', from: 'Kettlebell Sumo High Pull' },
  { name: 'Kettlebell One-Legged Deadlift', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell One-Legged Deadlift' },
  {
    name: 'Gorilla Row', level: 'intermediate', equipment: KETTLEBELL, side: 'alternating',
    muscles: ['middle back', 'lats', 'biceps', 'hamstrings', 'abdominals'],
    instructions: [
      'Stand with your feet wide and two kettlebells on the floor between them.',
      'Push your hips back with a flat back until you can hold both handles.',
      'Press one bell into the floor while you row the other to your hip.',
      'Lower it to the floor and row the other side. Keep your hips and shoulders level.',
    ],
  },
  { name: 'Kettlebell Figure 8', level: 'intermediate', equipment: KETTLEBELL, side: 'alternating', from: 'Kettlebell Figure 8' },
  { name: 'Lunge Pass Through', level: 'intermediate', equipment: KETTLEBELL, side: 'alternating', from: 'Lunge Pass Through' },
  { name: 'Kettlebell Windmill', level: 'intermediate', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell Windmill' },
  {
    name: 'Double Kettlebell Swing', level: 'intermediate', equipment: KETTLEBELL, side: 'both',
    muscles: ['glutes', 'hamstrings', 'lower back', 'abdominals', 'forearms'],
    instructions: [
      'Stand with your feet wide enough for two kettlebells to pass between your legs. Put both bells on the floor in front of you.',
      'Push your hips back, keep your back flat and take one handle in each hand.',
      'Hike both bells back between your legs.',
      'Drive your hips forward to stand tall and let the bells float to about chest height.',
      'Let them fall, then push your hips back for the next rep.',
    ],
  },

  // Kettlebell, expert
  { name: 'Turkish Get-Up', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell Turkish Get-Up (Lunge style)', fix: [['non- working', 'non-working'], ['then progressing', 'then progress']] },
  { name: 'One-Arm Kettlebell Snatch', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Snatch' },
  { name: 'Double Kettlebell Snatch', level: 'expert', equipment: KETTLEBELL, side: 'both', from: 'Double Kettlebell Snatch' },
  { name: 'One-Arm Kettlebell Clean and Jerk', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Kettlebell Clean and Jerk', muscles: ['shoulders', 'glutes', 'hamstrings', 'quadriceps', 'triceps'] },
  { name: 'Double Kettlebell Jerk', level: 'expert', equipment: KETTLEBELL, side: 'both', from: 'Double Kettlebell Jerk' },
  { name: 'Bent Press', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'Bent Press', fix: [['Begin my leaning', 'Begin by leaning'], ['vertically be extending', 'vertically by extending'], ['to your shoulders by', 'to your shoulder by']] },
  { name: 'Kettlebell Pistol Squat', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'Kettlebell Pistol Squat' },
  { name: 'One-Arm Overhead Kettlebell Squat', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'One-Arm Overhead Kettlebell Squats', fix: [['elbow.This', 'elbow. This']] },
  { name: 'Alternating Renegade Row', level: 'expert', equipment: KETTLEBELL, side: 'alternating', from: 'Alternating Renegade Row', fix: [['begin the kettlebell in the opposite hand', 'row the kettlebell in the opposite hand']] },
  { name: 'Bottoms-Up Clean', level: 'expert', equipment: KETTLEBELL, side: 'each', from: 'Bottoms-Up Clean From The Hang Position', fix: [['raise the kettlebell to your shoulder', 'raise the kettlebell to your shoulder so that it finishes upside down, with the bell above the handle']] },

  // Bodyweight and pull-up bar, beginner
  { name: 'Bodyweight Squat', level: 'beginner', equipment: BODYWEIGHT, side: 'both', from: 'Bodyweight Squat', fix: [['able,and', 'able, and']] },
  {
    name: 'Reverse Lunge', level: 'beginner', equipment: BODYWEIGHT, side: 'alternating',
    muscles: ['quadriceps', 'glutes', 'hamstrings'],
    instructions: [
      'Stand tall with your feet hip-width apart.',
      'Step back with one foot and lower until your back knee is just above the floor.',
      'Keep your chest up and your front foot flat.',
      'Push through your front foot to stand up, then change legs.',
    ],
  },
  { name: 'Walking Lunge', level: 'beginner', equipment: BODYWEIGHT, side: 'alternating', from: 'Bodyweight Walking Lunge' },
  { name: 'Push-Up', level: 'beginner', equipment: BODYWEIGHT, side: 'both', from: 'Pushups', fix: [['about 36 inches apart', 'a little wider than your shoulders'], ['at arms length', "at arm's length"]] },
  {
    name: 'Knee Push-Up', level: 'beginner', equipment: BODYWEIGHT, side: 'both',
    muscles: ['chest', 'shoulders', 'triceps'],
    instructions: [
      'Kneel and put your hands on the floor a little wider than your shoulders.',
      'Walk your hands forward until your body makes a straight line from your head to your knees.',
      'Lower your chest until it almost touches the floor.',
      'Push back up without letting your hips sag.',
    ],
  },
  { name: 'Plank', level: 'beginner', equipment: BODYWEIGHT, side: 'both', from: 'Plank' },
  { name: 'Side Plank', level: 'beginner', equipment: BODYWEIGHT, side: 'each', from: 'Side Bridge' },
  { name: 'Dead Bug', level: 'beginner', equipment: BODYWEIGHT, side: 'alternating', from: 'Dead Bug' },
  { name: 'Glute Bridge', level: 'beginner', equipment: BODYWEIGHT, side: 'both', from: 'Butt Lift (Bridge)' },
  { name: 'Single-Leg Glute Bridge', level: 'beginner', equipment: BODYWEIGHT, side: 'each', from: 'Single Leg Glute Bridge', fix: [['Lay on the floor', 'Lie on the floor']] },
  { name: 'Mountain Climber', level: 'beginner', equipment: BODYWEIGHT, side: 'alternating', from: 'Mountain Climbers', fix: [[' for 20-30 seconds', '']] },
  { name: 'Jumping Jack', level: 'beginner', equipment: BODYWEIGHT, side: 'both', from: 'Jumping Jacks' },
  { name: 'High Knees', level: 'beginner', equipment: BODYWEIGHT, side: 'alternating', from: 'High Knees' },
  {
    name: 'Bear Crawl', level: 'beginner', equipment: BODYWEIGHT, side: 'alternating',
    muscles: ['shoulders', 'abdominals', 'quadriceps', 'triceps'],
    instructions: [
      'Start on your hands and knees, then lift your knees about an inch off the floor.',
      'Move one hand and the opposite foot forward a short step.',
      'Move the other hand and foot. Keep your back flat and your hips low.',
      'Keep crawling for the distance or time you chose.',
    ],
  },
  { name: 'Superman', level: 'beginner', equipment: BODYWEIGHT, side: 'both', from: 'Superman', fix: [[' Note: When holding the contracted position, you should look like superman when he is flying.', '']] },
  {
    name: 'Dead Hang', level: 'beginner', equipment: BAR, side: 'both',
    muscles: ['forearms', 'lats', 'shoulders'],
    instructions: [
      'Hold the pull-up bar with your palms facing forward and your hands shoulder-width apart.',
      'Lift your feet and hang with straight arms.',
      'Keep your shoulders slightly pulled down, away from your ears, and breathe steadily.',
      'Put your feet down before your grip gives out.',
    ],
  },
  { name: 'Scapular Pull-Up', level: 'beginner', equipment: BAR, side: 'both', from: 'Scapular Pull-Up' },

  // Bodyweight and pull-up bar, intermediate
  { name: 'Pull-Up', level: 'intermediate', equipment: BAR, side: 'both', from: 'Pullups', fix: [[' using the prescribed grip. Note on grips: For a wide grip, your hands need to be spaced out at a distance wider than your shoulder width. For a medium grip, your hands need to be spaced out at a distance equal to your shoulder width and for a close grip at a distance smaller than your shoulder width.', ' and your hands about shoulder-width apart.'], ['at the chosen grip width, ', '']] },
  { name: 'Chin-Up', level: 'intermediate', equipment: BAR, side: 'both', from: 'Chin-Up' },
  {
    name: 'Negative Pull-Up', level: 'intermediate', equipment: BAR, side: 'both',
    muscles: ['lats', 'biceps', 'middle back', 'forearms'],
    instructions: [
      'Stand on something steady, or jump, so that your chin is above the bar. Your palms face forward.',
      'Hold still for a moment at the top.',
      'Lower yourself as slowly as you can, for 3 to 5 seconds, until your arms are straight.',
      'Put your feet down and go back to the top for the next rep.',
    ],
  },
  { name: 'Close-Grip Push-Up', level: 'intermediate', equipment: BODYWEIGHT, side: 'both', from: 'Push-Ups - Close Triceps Position' },
  { name: 'Wide Push-Up', level: 'intermediate', equipment: BODYWEIGHT, side: 'both', from: 'Push-Up Wide' },
  {
    name: 'Pike Push-Up', level: 'intermediate', equipment: BODYWEIGHT, side: 'both',
    muscles: ['shoulders', 'triceps', 'chest'],
    instructions: [
      'Start in a push-up position, then walk your feet in and lift your hips until your body makes an upside-down V.',
      'Bend your elbows and lower the top of your head toward the floor, slightly in front of your hands.',
      'Stop just before your head touches the floor.',
      'Push back up until your arms are straight, keeping your hips high.',
    ],
  },
  { name: 'Plyo Push-Up', level: 'intermediate', equipment: BODYWEIGHT, side: 'both', from: 'Plyo Push-up', fix: [['air borne', 'airborne']] },
  { name: 'Burpee', level: 'intermediate', equipment: BODYWEIGHT, side: 'both', from: 'Burpees' },
  { name: 'Jump Squat', level: 'intermediate', equipment: BODYWEIGHT, side: 'both', from: 'Freehand Jump Squat' },
  { name: 'Split Jump', level: 'intermediate', equipment: BODYWEIGHT, side: 'each', from: 'Split Jump' },
  {
    name: 'Hollow Hold', level: 'intermediate', equipment: BODYWEIGHT, side: 'both',
    muscles: ['abdominals', 'quadriceps'],
    instructions: [
      'Lie on your back with your arms stretched out behind your head and your legs straight.',
      'Press your lower back into the floor.',
      'Lift your shoulders and legs a little way off the floor and hold.',
      'If your lower back lifts, raise your legs higher or bend your knees.',
    ],
  },
  {
    // The source has only a version that lifts one knee at a time.
    name: 'Hanging Knee Raise', level: 'intermediate', equipment: BAR, side: 'both',
    muscles: ['abdominals', 'forearms'],
    instructions: [
      'Hang from the pull-up bar with straight arms and your palms facing forward.',
      'Lift both knees toward your chest without swinging.',
      'Stop for a moment at the top.',
      'Lower your legs slowly until they are straight.',
    ],
  },
  { name: 'V-Up', level: 'intermediate', equipment: BODYWEIGHT, side: 'both', from: 'Jackknife Sit-Up' },
  { name: 'Russian Twist', level: 'intermediate', equipment: BODYWEIGHT, side: 'alternating', from: 'Russian Twist' },

  // Bodyweight and pull-up bar, expert
  {
    // The source pulls the bar behind the neck, which strains the shoulders.
    name: 'Wide-Grip Pull-Up', level: 'expert', equipment: BAR, side: 'both',
    muscles: ['lats', 'middle back', 'biceps', 'forearms'],
    instructions: [
      'Hold the pull-up bar with your palms facing forward and your hands clearly wider than your shoulders.',
      'Hang with straight arms, then pull your shoulders down.',
      'Pull your elbows down toward your ribs until your chin is above the bar.',
      'Lower yourself slowly until your arms are straight.',
    ],
  },
  {
    // The source describes this on rings.
    name: 'Muscle-Up', level: 'expert', equipment: BAR, side: 'both',
    muscles: ['lats', 'triceps', 'chest', 'shoulders', 'biceps', 'forearms', 'abdominals'],
    instructions: [
      'Check that there is enough room above the bar and that the bar can\'t move. A bar that only rests in a doorway is not safe for this.',
      'Hang with your palms facing forward and your hands a little wider than your shoulders.',
      'Pull hard and fast, bringing the bar toward your lower chest.',
      'As your chest passes the bar, lean forward over it and turn your wrists and elbows above it.',
      'Push down until your arms are straight, then lower yourself under control.',
    ],
  },
  { name: 'Single-Arm Push-Up', level: 'expert', equipment: BODYWEIGHT, side: 'each', from: 'Single-Arm Push-Up', fix: [['Begin laying prone', 'Begin lying face down'], ['direction be extending', 'direction by extending']] },
  { name: 'Handstand Push-Up', level: 'expert', equipment: BODYWEIGHT, side: 'both', from: 'Handstand Push-Ups' },
  {
    name: 'Pistol Squat', level: 'expert', equipment: BODYWEIGHT, side: 'each',
    muscles: ['quadriceps', 'glutes', 'hamstrings', 'abdominals'],
    instructions: [
      'Stand on one leg with the other leg straight out in front of you. Hold your arms forward for balance.',
      'Sit back and down as low as you can with your heel on the floor.',
      'Keep your knee in line with your toes.',
      'Push through your whole foot to stand up without putting the other foot down.',
    ],
  },
  { name: 'Hanging Leg Raise', level: 'expert', equipment: BAR, side: 'both', from: 'Hanging Leg Raise', fix: [["with both arms extended at arms length in top of you", 'with both arms straight above you']] },
  {
    name: 'L-Sit Hang', level: 'expert', equipment: BAR, side: 'both',
    muscles: ['abdominals', 'quadriceps', 'forearms', 'lats'],
    instructions: [
      'Hang from the pull-up bar with straight arms and your shoulders pulled down.',
      'Lift both legs, with your knees straight, until they are level with the floor.',
      'Hold without swinging and keep breathing.',
      'Lower your legs slowly.',
    ],
  },

  // Band, beginner
  { name: 'Band-Assisted Pull-Up', level: 'beginner', equipment: ['band', 'pull-up-bar'], side: 'both', from: 'Band Assisted Pull-Up' },
  { name: 'Band Pull-Apart', level: 'beginner', equipment: BAND, side: 'both', from: 'Band Pull Apart' },
  {
    name: 'Band Row', level: 'beginner', equipment: BAND, side: 'both',
    muscles: ['middle back', 'lats', 'biceps'],
    instructions: [
      'Sit on the floor with your legs in front of you and loop the band around both feet. Check that it can\'t slip off.',
      'Sit tall and hold one end of the band in each hand with straight arms.',
      'Pull your hands to your ribs and squeeze your shoulder blades together.',
      'Let your arms straighten slowly.',
    ],
  },
  { name: 'Band Good Morning', level: 'beginner', equipment: BAND, side: 'both', from: 'Band Good Morning' },
  { name: 'Band Shoulder Press', level: 'beginner', equipment: BAND, side: 'both', from: 'Shoulder Press - With Bands' },
  { name: 'Band Squat', level: 'beginner', equipment: BAND, side: 'both', from: 'Squats - With Bands', fix: [['to the floor while exhaling', 'to the floor while inhaling']] },
];
