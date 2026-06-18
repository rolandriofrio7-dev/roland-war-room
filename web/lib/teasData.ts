import type { TEASUnit, TEASLesson, Flashcard } from './teasTypes';

function q(id: string, lessonId: string, question: string, answer: string) {
  return { id, lessonId, question, answer, timesCorrect: 0, timesMissed: 0, result: null as null };
}

export const DEFAULT_UNITS: TEASUnit[] = [
  { id: 'reading', title: 'Reading', quizStatus: 'not-taken' },
  { id: 'math', title: 'Mathematics', quizStatus: 'not-taken' },
  { id: 'science', title: 'Science', quizStatus: 'not-taken' },
  { id: 'english', title: 'English and Language Usage', quizStatus: 'not-taken' },
];

export const DEFAULT_LESSONS: TEASLesson[] = [
  // ─── READING ──────────────────────────────────────────────────────────────────
  { id: 'R.1.1', unitId: 'reading', title: 'Summarize a multi-paragraph text', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.1.1.q1','R.1.1','A summary of a passage should include: (A) Every minor detail (B) Main idea and key supporting points (C) Only the first paragraph (D) The author\'s opinion only','B — A summary captures the main idea and key supporting points without unnecessary detail.'),
    q('R.1.1.q2','R.1.1','Which best describes the main idea of a passage? (A) The first sentence (B) The central point the entire passage supports (C) The final paragraph (D) A list of all details','B — The main idea is the central claim or point the whole passage supports.'),
  ]},
  { id: 'R.1.2', unitId: 'reading', title: 'Make inferences and draw conclusions about purpose and meaning', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.1.2.q1','R.1.2','An inference is best described as: (A) A direct quote from the text (B) A conclusion drawn from evidence in the text (C) The author\'s stated opinion (D) A definition from the glossary','B — An inference is a logical conclusion based on evidence in the text, not stated directly.'),
    q('R.1.2.q2','R.1.2','A reader concludes a character is nervous based on the character biting their nails and avoiding eye contact. This is an example of: (A) Summarizing (B) Paraphrasing (C) Inferencing (D) Sequencing','C — The reader is drawing a conclusion not directly stated, using behavioral evidence.'),
  ]},
  { id: 'R.1.3', unitId: 'reading', title: 'Demonstrate comprehension of written directions', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.1.3.q1','R.1.3','When following written directions, the most important step is to: (A) Skim quickly (B) Read each step in order before starting (C) Skip unfamiliar words (D) Start immediately on step 1','B — Reading all steps first prevents errors caused by missing later instructions.'),
    q('R.1.3.q2','R.1.3','A set of directions says "Do not add water until step 4." A student adds water in step 2. This error resulted from: (A) Poor vocabulary (B) Not reading ahead (C) Misidentifying the sequence (D) Ignoring the conclusion','B — Reading ahead would have prevented this out-of-order error.'),
  ]},
  { id: 'R.1.4', unitId: 'reading', title: 'Locate specific information in a text', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.1.4.q1','R.1.4','Which text feature best helps locate specific information quickly? (A) Appendix (B) Index (C) Preface (D) Acknowledgments','B — An index lists topics alphabetically with page numbers for quick lookup.'),
    q('R.1.4.q2','R.1.4','A reader needs to find the definition of "osmosis" in a textbook. The best section to check first is: (A) The index (B) The preface (C) The glossary (D) The table of contents','C — A glossary provides definitions of key terms used in the text.'),
  ]},
  { id: 'R.1.5', unitId: 'reading', title: 'Analyze, interpret, and apply charts/graphs/visuals', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.1.5.q1','R.1.5','A bar graph shows patient recovery times for 3 treatments. The shortest bar represents: (A) The most patients (B) The longest recovery time (C) The fastest recovery time (D) The most expensive treatment','C — Bar length represents the measured value; shorter bar = lower value (faster recovery).'),
    q('R.1.5.q2','R.1.5','A line graph shows a steady upward slope over 6 months. This indicates: (A) A decrease in the variable (B) No change (C) A consistent increase over time (D) A peak followed by decline','C — An upward slope indicates the variable increased steadily over the time period.'),
  ]},
  { id: 'R.1.6', unitId: 'reading', title: 'Interpret events in a sequence', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.1.6.q1','R.1.6','Signal words that indicate sequence include: (A) However, although, but (B) First, next, then, finally (C) Because, therefore, as a result (D) For example, such as, including','B — First/next/then/finally are transitional words that signal the order of events.'),
    q('R.1.6.q2','R.1.6','A passage describes steps in wound care. To understand the correct procedure, a reader must identify the: (A) Author\'s purpose (B) Chronological order of steps (C) Bias in the text (D) Topic sentence only','B — Wound care is procedural — sequence is critical to correct application.'),
  ]},
  { id: 'R.2.1', unitId: 'reading', title: 'Distinguish fact vs opinion, misconceptions, and bias', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.2.1.q1','R.2.1','"The human heart has four chambers." This statement is: (A) An opinion (B) A bias (C) A fact (D) A misconception','C — This is a verifiable, objective statement supported by anatomy.'),
    q('R.2.1.q2','R.2.1','"Nurses are the most compassionate healthcare workers." This statement is: (A) A fact (B) An opinion (C) A hypothesis (D) A conclusion','B — This expresses a personal judgment that cannot be objectively verified.'),
  ]},
  { id: 'R.2.2', unitId: 'reading', title: 'Interpret words/phrases using context', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.2.2.q1','R.2.2','A student reads: "The physician was stoic, showing no emotion despite the difficult prognosis." The word "stoic" most likely means: (A) Cheerful (B) Unemotional and calm (C) Anxious (D) Talkative','B — Context clues "showing no emotion" directly define stoic.'),
    q('R.2.2.q2','R.2.2','Context clues help a reader: (A) Identify the author (B) Determine word meaning from surrounding text (C) Memorize definitions (D) Skip difficult words','B — Context clues are words or phrases near an unknown word that hint at its meaning.'),
  ]},
  { id: 'R.2.3', unitId: 'reading', title: 'Evaluate author\'s purpose', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.2.3.q1','R.2.3','An author\'s purpose is most commonly one of: (A) Inform, persuade, or entertain (B) Summarize, question, or disagree (C) Define, contrast, or enumerate (D) Hypothesize, test, or conclude','A — The three primary author purposes are to inform, persuade, or entertain.'),
    q('R.2.3.q2','R.2.3','A pamphlet urging readers to get vaccinated is primarily written to: (A) Entertain (B) Inform only (C) Persuade (D) Narrate','C — The use of urging language and a call to action indicates persuasive purpose.'),
  ]},
  { id: 'R.2.4', unitId: 'reading', title: 'Evaluate author\'s point of view/perspective', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.2.4.q1','R.2.4','An author who consistently uses words like "irresponsible" and "dangerous" to describe a policy is demonstrating: (A) Objective reporting (B) A negative point of view toward the policy (C) Scientific analysis (D) Neutral perspective','B — Loaded negative language reveals the author\'s biased viewpoint against the policy.'),
    q('R.2.4.q2','R.2.4','Point of view in a nonfiction text refers to: (A) The narrator\'s age (B) The author\'s perspective on the subject (C) The tone of dialogue (D) The setting of the passage','B — In nonfiction, point of view is the author\'s angle or stance toward the topic.'),
  ]},
  { id: 'R.3.1', unitId: 'reading', title: 'Use evidence to make predictions/inferences/conclusions', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.3.1.q1','R.3.1','A passage describes a patient refusing meals, avoiding visitors, and staying in bed all day. A reasonable inference is: (A) The patient is preparing for surgery (B) The patient may be experiencing depression (C) The patient dislikes the food (D) The patient has a physical injury only','B — Multiple behavioral cues together suggest a pattern consistent with depression.'),
    q('R.3.1.q2','R.3.1','Valid evidence used to support a conclusion in a passage should be: (A) Based on personal feelings (B) General assumptions (C) Specific and relevant to the claim (D) From a single sentence only','C — Strong conclusions require specific, relevant evidence that directly supports the claim.'),
  ]},
  { id: 'R.3.2', unitId: 'reading', title: 'Compare and contrast themes', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.3.2.q1','R.3.2','When comparing two passages on the same topic, a reader should identify: (A) Only the differences (B) Only the similarities (C) Both similarities and differences (D) The longer passage as correct','C — Comparing and contrasting requires identifying both what is similar and different.'),
    q('R.3.2.q2','R.3.2','Two articles discuss hand washing. Article A emphasizes reducing infection rates; Article B focuses on patient comfort. These represent: (A) The same theme (B) Contradictory facts (C) Different thematic focuses on the same topic (D) Different topics entirely','C — Both address hand washing but with different thematic emphases.'),
  ]},
  { id: 'R.3.3', unitId: 'reading', title: 'Evaluate an argument', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.3.3.q1','R.3.3','A strong argument must include: (A) Personal stories only (B) A clear claim supported by relevant evidence (C) Emotional appeals only (D) Multiple authors','B — Arguments require a clear claim (position) and supporting evidence to be effective.'),
    q('R.3.3.q2','R.3.3','An argument that uses only anecdotes without data is considered: (A) Well-supported (B) Weakly supported (C) Objective (D) Scientifically valid','B — Anecdotes alone are insufficient; strong arguments need broader evidence.'),
  ]},
  { id: 'R.3.4', unitId: 'reading', title: 'Evaluate and integrate data across multiple sources/formats', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('R.3.4.q1','R.3.4','A nurse reads a written article and reviews a chart showing the same data. Using both together is an example of: (A) Plagiarism (B) Integrating information across formats (C) Summarizing (D) Bias','B — Combining written text and visual data is integrating across formats.'),
    q('R.3.4.q2','R.3.4','When two sources disagree, a reader should: (A) Always trust the older source (B) Discard both sources (C) Evaluate the credibility and evidence of each (D) Use the shorter source','C — Credibility and quality of evidence should guide which source to trust.'),
  ]},

  // ─── MATHEMATICS ──────────────────────────────────────────────────────────────
  { id: 'M.1.1', unitId: 'math', title: 'Convert fractions, decimals, and percentages', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.1.q1','M.1.1','Convert 3/4 to a decimal. (A) 0.25 (B) 0.50 (C) 0.75 (D) 1.33','C — 3 ÷ 4 = 0.75'),
    q('M.1.1.q2','M.1.1','Convert 0.35 to a percentage. (A) 3.5% (B) 35% (C) 350% (D) 0.35%','B — Multiply the decimal by 100: 0.35 × 100 = 35%.'),
  ]},
  { id: 'M.1.2', unitId: 'math', title: 'Arithmetic operations with rational numbers', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.2.q1','M.1.2','Calculate: 1/3 + 1/6 = ? (A) 2/9 (B) 1/2 (C) 2/6 (D) 1/3','B — Common denominator is 6: 2/6 + 1/6 = 3/6 = 1/2.'),
    q('M.1.2.q2','M.1.2','Calculate: −8 × (−3) = ? (A) −24 (B) 24 (C) −11 (D) 11','B — Negative × negative = positive. −8 × −3 = 24.'),
  ]},
  { id: 'M.1.3', unitId: 'math', title: 'Compare and order rational numbers', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.3.q1','M.1.3','Order from least to greatest: 0.5, 1/3, 0.75, 2/5 (A) 1/3, 2/5, 0.5, 0.75 (B) 0.75, 0.5, 2/5, 1/3 (C) 0.5, 1/3, 2/5, 0.75 (D) 1/3, 0.5, 2/5, 0.75','A — Convert all to decimals: 0.333, 0.4, 0.5, 0.75. Least to greatest: 1/3, 2/5, 0.5, 0.75.'),
    q('M.1.3.q2','M.1.3','Which is the largest? (A) −2 (B) −0.5 (C) 0 (D) −1','C — On the number line, 0 is greater than all negative numbers.'),
  ]},
  { id: 'M.1.4', unitId: 'math', title: 'Solve equations with one variable', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.4.q1','M.1.4','Solve: 3x + 7 = 22. x = ? (A) 3 (B) 4 (C) 5 (D) 6','C — 3x = 22 − 7 = 15; x = 15 ÷ 3 = 5.'),
    q('M.1.4.q2','M.1.4','Solve: x/4 = 8. x = ? (A) 2 (B) 4 (C) 16 (D) 32','D — x = 8 × 4 = 32.'),
  ]},
  { id: 'M.1.5', unitId: 'math', title: 'Real-world problems with real numbers', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.5.q1','M.1.5','A patient takes 250 mg of medication 3 times a day. How many mg in a 7-day supply? (A) 750 mg (B) 1,750 mg (C) 5,250 mg (D) 3,500 mg','C — 250 × 3 × 7 = 5,250 mg.'),
    q('M.1.5.q2','M.1.5','A nurse works 8.5 hours per shift, 4 shifts per week. How many hours per week? (A) 32 (B) 34 (C) 38 (D) 40','B — 8.5 × 4 = 34 hours.'),
  ]},
  { id: 'M.1.6', unitId: 'math', title: 'Percent problems', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.6.q1','M.1.6','What is 15% of 80? (A) 10 (B) 12 (C) 15 (D) 16','B — 0.15 × 80 = 12.'),
    q('M.1.6.q2','M.1.6','A drug dose is reduced by 20% from 500 mg. What is the new dose? (A) 400 mg (B) 420 mg (C) 450 mg (D) 480 mg','A — 500 × 0.20 = 100; 500 − 100 = 400 mg.'),
  ]},
  { id: 'M.1.7', unitId: 'math', title: 'Estimation and rounding', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.7.q1','M.1.7','Round 3.678 to the nearest tenth. (A) 3.6 (B) 3.7 (C) 3.68 (D) 4.0','B — The hundredths digit is 7 ≥ 5, so round the tenths digit up: 3.7.'),
    q('M.1.7.q2','M.1.7','Estimate 49.7 × 11.2 by rounding each to the nearest whole number. (A) 500 (B) 550 (C) 600 (D) 650','B — 50 × 11 = 550.'),
  ]},
  { id: 'M.1.8', unitId: 'math', title: 'Proportions', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.8.q1','M.1.8','If 3 tablets contain 750 mg, how many mg are in 5 tablets? (A) 1,000 mg (B) 1,250 mg (C) 1,500 mg (D) 2,250 mg','B — 750/3 = 250 mg per tablet; 250 × 5 = 1,250 mg.'),
    q('M.1.8.q2','M.1.8','Solve the proportion: 2/5 = x/20. x = ? (A) 4 (B) 6 (C) 8 (D) 10','C — Cross-multiply: 2 × 20 = 5x → 40 = 5x → x = 8.'),
  ]},
  { id: 'M.1.9', unitId: 'math', title: 'Ratios and rates of change', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.9.q1','M.1.9','A solution has 4 parts saline to 1 part medication. The ratio of medication to total solution is: (A) 1:4 (B) 4:1 (C) 1:5 (D) 4:5','C — Total parts = 4 + 1 = 5; medication to total = 1:5.'),
    q('M.1.9.q2','M.1.9','A patient\'s weight increased from 150 lbs to 165 lbs. The rate of change is: (A) 5% (B) 10% (C) 15% (D) 20%','B — (165 − 150)/150 × 100 = 10%.'),
  ]},
  { id: 'M.1.10', unitId: 'math', title: 'Expressions, equations, and inequalities', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.1.10.q1','M.1.10','Which inequality represents "x is at least 5"? (A) x < 5 (B) x > 5 (C) x ≥ 5 (D) x ≤ 5','C — "At least 5" means x can equal 5 or be greater: x ≥ 5.'),
    q('M.1.10.q2','M.1.10','Simplify the expression: 4(2x + 3) − 5. (A) 8x + 7 (B) 8x + 12 (C) 8x − 2 (D) 6x + 7','A — 4 × 2x + 4 × 3 − 5 = 8x + 12 − 5 = 8x + 7.'),
  ]},
  { id: 'M.2.1', unitId: 'math', title: 'Interpret tables, charts, and graphs', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.2.1.q1','M.2.1','A table shows blood pressure readings at 4 time points. The highest reading is at hour 2. This is best shown by: (A) Scanning the table for the largest value (B) Adding all values (C) Finding the median (D) Graphing the data first','A — To find the highest value in a table, locate the largest number directly.'),
    q('M.2.1.q2','M.2.1','A pie chart shows 40% of patients had mild symptoms. In a sample of 200 patients, how many had mild symptoms? (A) 40 (B) 60 (C) 80 (D) 100','C — 40% × 200 = 80 patients.'),
  ]},
  { id: 'M.2.2', unitId: 'math', title: 'Evaluate data sets using statistics', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.2.2.q1','M.2.2','What is the mean of: 4, 8, 10, 6, 12? (A) 6 (B) 7 (C) 8 (D) 10','C — Sum = 40; 40 ÷ 5 = 8.'),
    q('M.2.2.q2','M.2.2','What is the median of: 3, 7, 9, 1, 5? (A) 3 (B) 5 (C) 7 (D) 9','B — Ordered: 1, 3, 5, 7, 9. Middle value = 5.'),
  ]},
  { id: 'M.2.3', unitId: 'math', title: 'Explain relationship between two variables', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.2.3.q1','M.2.3','A graph shows that as exercise hours increase, resting heart rate decreases. This is: (A) A positive correlation (B) No correlation (C) A negative correlation (D) Causation only','C — As one variable increases and the other decreases, this is a negative correlation.'),
    q('M.2.3.q2','M.2.3','Correlation means: (A) One variable causes the other (B) Two variables move in a related pattern (C) Two variables are identical (D) Data is accurate','B — Correlation describes a relationship pattern, not necessarily causation.'),
  ]},
  { id: 'M.2.4', unitId: 'math', title: 'Calculate geometric quantities', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.2.4.q1','M.2.4','What is the area of a rectangle 8 cm wide and 5 cm tall? (A) 13 cm² (B) 26 cm² (C) 40 cm² (D) 56 cm²','C — Area = length × width = 8 × 5 = 40 cm².'),
    q('M.2.4.q2','M.2.4','The circumference of a circle with radius 7 is approximately: (A) 22 (B) 44 (C) 154 (D) 22π²','B — C = 2πr ≈ 2 × 3.14 × 7 ≈ 43.96 ≈ 44.'),
  ]},
  { id: 'M.2.5', unitId: 'math', title: 'Convert standard and metric systems', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('M.2.5.q1','M.2.5','1 kilogram equals how many grams? (A) 10 (B) 100 (C) 1,000 (D) 10,000','C — 1 kg = 1,000 g (kilo = 1,000).'),
    q('M.2.5.q2','M.2.5','Convert 5 feet to inches. (A) 50 in (B) 55 in (C) 60 in (D) 65 in','C — 1 foot = 12 inches; 5 × 12 = 60 inches.'),
  ]},

  // ─── SCIENCE ──────────────────────────────────────────────────────────────────
  { id: 'S.1.1', unitId: 'science', title: 'General orientation of human anatomy', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.1.q1','S.1.1','In anatomical position, the body is: (A) Lying face down (B) Standing upright, facing forward, palms facing forward (C) Standing with arms crossed (D) Seated with knees bent','B — Anatomical position: standing erect, facing forward, arms at sides, palms facing anteriorly.'),
    q('S.1.1.q2','S.1.1','The term "superior" in anatomy means: (A) Below (B) Toward the front (C) Above (D) Toward the back','C — Superior means above or toward the head.'),
  ]},
  { id: 'S.1.2', unitId: 'science', title: 'Respiratory system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.2.q1','S.1.2','Gas exchange (O₂ and CO₂) in the lungs occurs at the: (A) Trachea (B) Bronchi (C) Alveoli (D) Diaphragm','C — Alveoli are the tiny air sacs where gas exchange between air and blood occurs.'),
    q('S.1.2.q2','S.1.2','The primary muscle used for breathing is the: (A) Intercostal muscles (B) Diaphragm (C) Pectoralis major (D) Abdominal muscles','B — The diaphragm is the dome-shaped muscle that drives inhalation and exhalation.'),
  ]},
  { id: 'S.1.3', unitId: 'science', title: 'Cardiovascular system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.3.q1','S.1.3','The heart chamber that pumps oxygenated blood to the body is the: (A) Right atrium (B) Right ventricle (C) Left atrium (D) Left ventricle','D — The left ventricle pumps oxygenated blood into the aorta and throughout the body.'),
    q('S.1.3.q2','S.1.3','Arteries carry blood: (A) Toward the heart (B) Away from the heart (C) Only to the lungs (D) Only to the brain','B — Arteries carry blood away from the heart; veins return blood to the heart.'),
  ]},
  { id: 'S.1.4', unitId: 'science', title: 'Digestive system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.4.q1','S.1.4','Where does most chemical digestion and nutrient absorption occur? (A) Stomach (B) Large intestine (C) Small intestine (D) Esophagus','C — The small intestine is the primary site of digestion and nutrient absorption.'),
    q('S.1.4.q2','S.1.4','The bolus is: (A) A digestive enzyme (B) The chewed, moistened ball of food swallowed (C) Stomach acid (D) Waste exiting the colon','B — A bolus is the mass of chewed food mixed with saliva that is swallowed.'),
  ]},
  { id: 'S.1.5', unitId: 'science', title: 'Nervous system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.5.q1','S.1.5','The central nervous system (CNS) consists of the: (A) Nerves throughout the body (B) Brain and spinal cord (C) Autonomic and somatic divisions (D) Sympathetic and parasympathetic systems','B — The CNS includes the brain and spinal cord; the peripheral nervous system (PNS) includes everything else.'),
    q('S.1.5.q2','S.1.5','A synapse is: (A) A type of neuron (B) The junction between two neurons where signals are transmitted (C) A brain region (D) A reflex arc','B — A synapse is the gap between neurons where neurotransmitters carry signals.'),
  ]},
  { id: 'S.1.6', unitId: 'science', title: 'Muscular system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.6.q1','S.1.6','Cardiac muscle is: (A) Voluntary and striated (B) Involuntary and striated (C) Voluntary and smooth (D) Involuntary and smooth','B — Cardiac muscle is involuntary (cannot be consciously controlled) and striated.'),
    q('S.1.6.q2','S.1.6','Smooth muscle is found in: (A) The biceps (B) The heart (C) Blood vessels and intestines (D) Facial muscles','C — Smooth muscle lines hollow organs like blood vessels and the GI tract.'),
  ]},
  { id: 'S.1.7', unitId: 'science', title: 'Reproductive system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.7.q1','S.1.7','Fertilization most commonly occurs in the: (A) Uterus (B) Ovary (C) Fallopian tube (D) Cervix','C — The sperm typically fertilizes the egg in the fallopian tube.'),
    q('S.1.7.q2','S.1.7','Meiosis produces: (A) Two identical diploid cells (B) Four genetically unique haploid cells (C) Two genetically unique diploid cells (D) One haploid cell','B — Meiosis results in 4 genetically unique haploid cells (gametes).'),
  ]},
  { id: 'S.1.8', unitId: 'science', title: 'Integumentary system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.8.q1','S.1.8','The outermost layer of the skin is the: (A) Dermis (B) Hypodermis (C) Epidermis (D) Subcutaneous layer','C — The epidermis is the outermost, protective layer of skin.'),
    q('S.1.8.q2','S.1.8','The primary function of the integumentary system includes: (A) Hormone production (B) Blood filtration (C) Protection, temperature regulation, and sensation (D) Gas exchange','C — The integumentary system protects, regulates temperature, and provides sensory input.'),
  ]},
  { id: 'S.1.9', unitId: 'science', title: 'Endocrine system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.9.q1','S.1.9','Insulin is produced by the: (A) Thyroid gland (B) Adrenal gland (C) Pancreas (D) Pituitary gland','C — The pancreas produces insulin (beta cells) and glucagon (alpha cells).'),
    q('S.1.9.q2','S.1.9','Hormones are chemicals released by endocrine glands that: (A) Travel through nerves (B) Directly destroy pathogens (C) Travel through the bloodstream to target organs (D) Only act locally','C — Hormones are secreted into the blood and travel to target organs or tissues.'),
  ]},
  { id: 'S.1.10', unitId: 'science', title: 'Urinary system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.10.q1','S.1.10','The functional unit of the kidney is the: (A) Glomerulus (B) Nephron (C) Ureter (D) Renal cortex','B — The nephron is the basic structural and functional unit responsible for filtering blood.'),
    q('S.1.10.q2','S.1.10','The primary function of the kidneys is to: (A) Produce red blood cells (B) Filter blood and produce urine (C) Store bile (D) Regulate blood pressure only','B — Kidneys filter waste from blood and produce urine for excretion.'),
  ]},
  { id: 'S.1.11', unitId: 'science', title: 'Immune system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.11.q1','S.1.11','Innate immunity differs from adaptive immunity in that innate: (A) Is slower to respond (B) Produces antibodies (C) Is non-specific and acts immediately (D) Requires prior exposure','C — Innate immunity is the body\'s immediate, non-specific first line of defense.'),
    q('S.1.11.q2','S.1.11','Antibodies are produced by: (A) T cells (B) B cells (C) Neutrophils (D) Red blood cells','B — B cells (plasma cells) produce antibodies as part of the adaptive immune response.'),
  ]},
  { id: 'S.1.12', unitId: 'science', title: 'Skeletal system', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.1.12.q1','S.1.12','Red blood cells are produced in the: (A) Lymph nodes (B) Spleen (C) Bone marrow (D) Thymus','C — Red blood cells (and other blood cells) are made in the red bone marrow.'),
    q('S.1.12.q2','S.1.12','The axial skeleton includes: (A) Arms and legs (B) Skull, vertebral column, and rib cage (C) Pelvis and shoulder girdles (D) Hands and feet','B — The axial skeleton forms the central axis: skull, spine, and thoracic cage.'),
  ]},
  { id: 'S.2.1', unitId: 'science', title: 'Cell structure/function/organization', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.2.1.q1','S.2.1','Which organelle is known as the "powerhouse of the cell"? (A) Ribosome (B) Golgi apparatus (C) Mitochondria (D) Nucleus','C — Mitochondria produce ATP through cellular respiration.'),
    q('S.2.1.q2','S.2.1','The plasma membrane regulates what enters and exits the cell. Its structure is best described as: (A) A rigid wall (B) A phospholipid bilayer (C) A protein shell (D) A carbohydrate matrix','B — The plasma membrane is a selectively permeable phospholipid bilayer.'),
  ]},
  { id: 'S.2.2', unitId: 'science', title: 'Genetic material and protein structure', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.2.2.q1','S.2.2','Transcription is the process of: (A) DNA → Protein (B) DNA → mRNA (C) mRNA → Protein (D) Protein → DNA','B — Transcription copies DNA into mRNA in the nucleus.'),
    q('S.2.2.q2','S.2.2','Translation is the process of: (A) DNA → mRNA (B) DNA copying itself (C) mRNA → Protein (D) mRNA → DNA','C — Translation reads mRNA codons at the ribosome to build a protein chain.'),
  ]},
  { id: 'S.2.3', unitId: 'science', title: 'Mendel\'s laws of inheritance', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.2.3.q1','S.2.3','In a monohybrid cross between two heterozygous parents (Bb × Bb), what percent of offspring will show the dominant phenotype? (A) 25% (B) 50% (C) 75% (D) 100%','C — Punnett square: BB, Bb, Bb, bb — 3 dominant : 1 recessive = 75%.'),
    q('S.2.3.q2','S.2.3','A trait that only appears when two copies of the allele are present is: (A) Dominant (B) Codominant (C) Recessive (D) Heterozygous','C — Recessive traits only appear in the homozygous recessive genotype (bb).'),
  ]},
  { id: 'S.2.4', unitId: 'science', title: 'Macromolecules', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.2.4.q1','S.2.4','The monomer of proteins is: (A) Glucose (B) Nucleotides (C) Amino acids (D) Fatty acids','C — Proteins are polymers of amino acids linked by peptide bonds.'),
    q('S.2.4.q2','S.2.4','Which macromolecule stores long-term energy and is hydrophobic? (A) Carbohydrates (B) Proteins (C) Nucleic acids (D) Lipids','D — Lipids (fats) are hydrophobic and store more energy per gram than carbohydrates.'),
  ]},
  { id: 'S.2.5', unitId: 'science', title: 'Microorganisms in disease', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.2.5.q1','S.2.5','Which type of microorganism can only replicate inside a host cell? (A) Bacteria (B) Fungi (C) Virus (D) Protozoa','C — Viruses are not living cells; they require a host cell to replicate.'),
    q('S.2.5.q2','S.2.5','Antibiotics are effective against: (A) Viruses (B) Bacteria (C) Prions (D) All microorganisms','B — Antibiotics target bacterial cell structures and processes; they do not affect viruses.'),
  ]},
  { id: 'S.3.1', unitId: 'science', title: 'Atomic structure', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.3.1.q1','S.3.1','The atomic number of an element represents the number of: (A) Neutrons (B) Protons (C) Electrons only (D) Protons and neutrons','B — The atomic number equals the number of protons in the nucleus.'),
    q('S.3.1.q2','S.3.1','Isotopes of the same element differ in their number of: (A) Protons (B) Electrons (C) Neutrons (D) Electron shells','C — Isotopes have the same number of protons but different numbers of neutrons.'),
  ]},
  { id: 'S.3.2', unitId: 'science', title: 'Physical properties and changes of matter', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.3.2.q1','S.3.2','Dissolving salt in water is a: (A) Chemical change (B) Nuclear change (C) Physical change (D) Biological change','C — Dissolving is a physical change; the salt can be recovered by evaporation.'),
    q('S.3.2.q2','S.3.2','Which is a chemical property? (A) Density (B) Color (C) Flammability (D) Boiling point','C — Flammability describes how a substance reacts chemically with oxygen.'),
  ]},
  { id: 'S.3.3', unitId: 'science', title: 'Chemical reactions', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.3.3.q1','S.3.3','In a chemical equation, the reactants are written: (A) On the right side (B) On the left side (C) Above the arrow (D) Below the arrow','B — Reactants are written on the left side of the arrow; products on the right.'),
    q('S.3.3.q2','S.3.3','A reaction that releases energy (heat) to the surroundings is: (A) Endothermic (B) Exothermic (C) Neutral (D) Catalytic','B — Exothermic reactions release energy; endothermic reactions absorb energy.'),
  ]},
  { id: 'S.3.4', unitId: 'science', title: 'Conditions affecting chemical reactions', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.3.4.q1','S.3.4','A catalyst speeds up a reaction by: (A) Adding more reactants (B) Lowering the activation energy (C) Increasing temperature (D) Removing products','B — Catalysts lower activation energy so reactions proceed faster without being consumed.'),
    q('S.3.4.q2','S.3.4','Increasing temperature generally: (A) Slows reaction rate (B) Has no effect (C) Increases reaction rate (D) Destroys all enzymes','C — Higher temperatures increase molecular movement, raising collision frequency and reaction rate.'),
  ]},
  { id: 'S.3.5', unitId: 'science', title: 'Properties of solutions', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.3.5.q1','S.3.5','In a solution, the solute is: (A) The liquid that does the dissolving (B) The substance that is dissolved (C) Always a solid (D) Always water','B — The solute is the dissolved substance; the solvent is what does the dissolving.'),
    q('S.3.5.q2','S.3.5','A hypertonic solution has a: (A) Lower solute concentration than the cell (B) Equal solute concentration to the cell (C) Higher solute concentration than the cell (D) No solute','C — Hypertonic solutions have higher solute concentration than the cell, causing water to leave the cell.'),
  ]},
  { id: 'S.3.6', unitId: 'science', title: 'Acids and bases', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.3.6.q1','S.3.6','A solution with a pH of 3 is: (A) Basic (B) Neutral (C) Acidic (D) Non-reactive','C — pH below 7 is acidic; pH 7 is neutral; pH above 7 is basic.'),
    q('S.3.6.q2','S.3.6','Normal blood pH is approximately: (A) 6.0 (B) 7.4 (C) 8.0 (D) 9.0','B — Normal blood pH is 7.35–7.45, maintained by buffer systems.'),
  ]},
  { id: 'S.4.1', unitId: 'science', title: 'Scientific measurements and tools', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.4.1.q1','S.4.1','The SI unit for mass is the: (A) Pound (B) Liter (C) Kilogram (D) Newton','C — The SI (metric) unit for mass is the kilogram (kg).'),
    q('S.4.1.q2','S.4.1','A graduated cylinder is used to measure: (A) Mass (B) Temperature (C) Liquid volume (D) Length','C — Graduated cylinders measure liquid volume in milliliters (mL).'),
  ]},
  { id: 'S.4.2', unitId: 'science', title: 'Logic and evidence in explanations', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.4.2.q1','S.4.2','Scientific evidence must be: (A) Based on personal belief (B) Observable, measurable, and repeatable (C) Collected by a single researcher (D) Always published in a textbook','B — Valid scientific evidence is observable, measurable, and can be reproduced.'),
    q('S.4.2.q2','S.4.2','A scientific claim is strongest when supported by: (A) One experiment (B) Personal testimony (C) Multiple independent experiments with consistent results (D) Expert opinion alone','C — Repeated, independent experiments that yield consistent results strengthen scientific claims.'),
  ]},
  { id: 'S.4.3', unitId: 'science', title: 'Predict relationships among events/objects/processes', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.4.3.q1','S.4.3','If increasing calcium intake strengthens bones, we can predict that calcium deficiency will: (A) Strengthen bones (B) Have no effect (C) Weaken bones (D) Increase bone density','C — Based on the inverse relationship, less calcium leads to weaker bones.'),
    q('S.4.3.q2','S.4.3','A scientific prediction should be: (A) Based only on prior knowledge (B) Testable and based on existing evidence (C) Impossible to disprove (D) Based on personal opinion','B — Valid predictions are testable and grounded in evidence.'),
  ]},
  { id: 'S.4.4', unitId: 'science', title: 'Scientific method and investigations', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('S.4.4.q1','S.4.4','In a controlled experiment, the variable deliberately changed by the researcher is the: (A) Dependent variable (B) Controlled variable (C) Independent variable (D) Extraneous variable','C — The independent variable is intentionally manipulated; the dependent variable is measured.'),
    q('S.4.4.q2','S.4.4','A hypothesis is best described as: (A) A proven scientific fact (B) A testable prediction or explanation based on prior knowledge (C) A conclusion after an experiment (D) A random guess','B — A hypothesis is an educated, testable prediction made before an experiment.'),
  ]},

  // ─── ENGLISH ──────────────────────────────────────────────────────────────────
  { id: 'E.1.1', unitId: 'english', title: 'Spelling', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.1.1.q1','E.1.1','Which word is spelled correctly? (A) Recieve (B) Occurance (C) Necessary (D) Accomodate','C — "Necessary" has one c and two s\'s: necessary. Common mnemonic: one collar, two socks.'),
    q('E.1.1.q2','E.1.1','Which word is spelled correctly? (A) Pharmeceutical (B) Pharmaceutical (C) Pharmicutical (D) Pharmaceutcal','B — Pharmaceutical: pharm-a-ceu-ti-cal.'),
  ]},
  { id: 'E.1.2', unitId: 'english', title: 'Punctuation', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.1.2.q1','E.1.2','Which sentence uses a semicolon correctly? (A) The nurse was tired; but she continued. (B) She took vitals; documented them; and reported. (C) The patient rested; the nurse charted her notes. (D) She called; the doctor.','C — A semicolon correctly joins two independent clauses without a conjunction.'),
    q('E.1.2.q2','E.1.2','A comma is needed in which sentence? (A) I studied and I passed. (B) After completing the exam I felt relieved. (C) She slept soundly. (D) He ate quickly.','B — An introductory adverbial phrase ("After completing the exam") should be followed by a comma.'),
  ]},
  { id: 'E.1.3', unitId: 'english', title: 'Sentence structure', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.1.3.q1','E.1.3','Which is a run-on sentence? (A) The patient was tired, so she rested. (B) She rested the nurse documented. (C) After the exam, he slept. (D) She called the doctor immediately.','B — "She rested the nurse documented" fuses two independent clauses without punctuation.'),
    q('E.1.3.q2','E.1.3','A sentence fragment is: (A) A sentence with a comma (B) A group of words missing a subject or verb (C) A sentence with two clauses (D) A sentence with a semicolon','B — A fragment is incomplete because it lacks a subject, a verb, or both.'),
  ]},
  { id: 'E.2.1', unitId: 'english', title: 'Grammar for clarity', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.2.1.q1','E.2.1','Which sentence has correct subject-verb agreement? (A) The team are playing well. (B) Each of the nurses were tired. (C) Neither the doctor nor the nurses were informed. (D) The data shows different results.','C — "Neither...nor" takes the verb that agrees with the nearest subject (nurses = plural = were).'),
    q('E.2.1.q2','E.2.1','Select the correct pronoun: "Each student must submit ___ own assignment." (A) their (B) his or her (C) our (D) its','B — "Each" is singular; "his or her" is the grammatically precise singular choice.'),
  ]},
  { id: 'E.2.2', unitId: 'english', title: 'Language, audience, and rhetorical context', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.2.2.q1','E.2.2','A nurse explaining a diagnosis to a patient should use: (A) Medical jargon (B) Technical abbreviations (C) Plain, accessible language (D) Latin terminology','C — Patient communication requires clear, non-technical language for comprehension.'),
    q('E.2.2.q2','E.2.2','Rhetorical context refers to: (A) The grammar rules used (B) The purpose, audience, and situation of communication (C) The word count of a document (D) The publication format','B — Rhetorical context includes why, for whom, and in what situation a message is communicated.'),
  ]},
  { id: 'E.2.3', unitId: 'english', title: 'Well-organized paragraph', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.2.3.q1','E.2.3','The topic sentence of a paragraph: (A) Concludes the main idea (B) States the main idea of the paragraph (C) Provides a specific detail (D) Contains transition words only','B — The topic sentence introduces the main idea that the paragraph develops.'),
    q('E.2.3.q2','E.2.3','Coherence in a paragraph means: (A) All sentences are long (B) Ideas flow logically and are clearly connected (C) The paragraph uses many examples (D) The conclusion is repeated','B — Coherence means sentences connect logically, making the paragraph easy to follow.'),
  ]},
  { id: 'E.3.1', unitId: 'english', title: 'Writing process', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.3.1.q1','E.3.1','The correct order of the writing process is: (A) Draft, prewrite, revise, edit (B) Edit, draft, prewrite, publish (C) Prewrite, draft, revise, edit (D) Revise, prewrite, draft, edit','C — The writing process: prewriting → drafting → revising → editing (then publishing).'),
    q('E.3.1.q2','E.3.1','The revision stage of writing focuses on: (A) Correcting spelling errors (B) Fixing punctuation (C) Improving content, organization, and clarity (D) Formatting the document','C — Revision addresses content, structure, and clarity; editing addresses mechanics.'),
  ]},
  { id: 'E.3.2', unitId: 'english', title: 'Word parts and meaning', status: 'not-started', confidence: 'medium', isWeak: false, notes: '', questions: [
    q('E.3.2.q1','E.3.2','The prefix "hyper-" means: (A) Below (B) Above or excessive (C) Around (D) Without','B — Hyper = above/excessive (e.g., hypertension = high blood pressure).'),
    q('E.3.2.q2','E.3.2','The suffix "-itis" means: (A) Removal of (B) Study of (C) Inflammation of (D) Enlargement of','C — "-itis" indicates inflammation (e.g., appendicitis = inflammation of the appendix).'),
  ]},
];

export const DEFAULT_FLASHCARDS: Flashcard[] = [
  // Science
  { id: 'fc-acid', term: 'Acid', definition: 'A substance that donates protons (H⁺ ions) in solution; has a pH below 7.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-base', term: 'Base', definition: 'A substance that accepts protons or donates OH⁻ ions; has a pH above 7.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-activation-energy', term: 'Activation Energy', definition: 'The minimum energy required to start a chemical reaction.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-active-immunity', term: 'Active Immunity', definition: 'Immunity produced by the body\'s own immune response after exposure to an antigen (natural) or vaccination.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-active-transport', term: 'Active Transport', definition: 'Movement of molecules across a membrane against the concentration gradient, requiring energy (ATP).', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-adaptive-defense', term: 'Adaptive Defense', definition: 'The specific immune response that targets particular pathogens; includes B and T cell responses.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-alveoli', term: 'Alveoli', definition: 'Tiny air sacs in the lungs where gas exchange (O₂ in, CO₂ out) occurs between air and blood.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-amino-acids', term: 'Amino Acids', definition: 'The building blocks (monomers) of proteins, linked together by peptide bonds.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-anatomical-position', term: 'Anatomical Position', definition: 'The standard body reference: standing erect, facing forward, arms at sides, palms facing anteriorly.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-antibody', term: 'Antibody', definition: 'A protein produced by B cells (plasma cells) that binds specifically to an antigen to neutralize it.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-antigens', term: 'Antigens', definition: 'Foreign molecules (often on pathogens) that trigger an immune response and antibody production.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-arteries', term: 'Arteries', definition: 'Blood vessels that carry blood away from the heart; carry oxygenated blood (except pulmonary artery).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-atom', term: 'Atom', definition: 'The smallest unit of an element that retains the chemical properties of that element.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-atomic-number', term: 'Atomic Number', definition: 'The number of protons in the nucleus of an atom; defines the element.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-autonomic-nervous', term: 'Autonomic Nervous System', definition: 'The part of the PNS that controls involuntary functions; includes sympathetic (fight-or-flight) and parasympathetic (rest-and-digest) divisions.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-b-cells', term: 'B Cells', definition: 'Lymphocytes that produce antibodies as part of the adaptive (humoral) immune response.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-bacteria', term: 'Bacteria', definition: 'Single-celled prokaryotic microorganisms; some are pathogenic, some are beneficial; treatable with antibiotics.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-bolus', term: 'Bolus', definition: 'A chewed, moistened ball of food formed in the mouth before swallowing.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-bone-marrow', term: 'Bone Marrow', definition: 'Soft tissue inside bones; red marrow produces blood cells (hematopoiesis); yellow marrow stores fat.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-capillaries', term: 'Capillaries', definition: 'Smallest blood vessels where gas and nutrient exchange occurs between blood and tissues.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-carbohydrates', term: 'Carbohydrates', definition: 'Macromolecules made of C, H, O; primary energy source; monomers are monosaccharides (e.g., glucose).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-cardiac-muscle', term: 'Cardiac Muscle', definition: 'Involuntary, striated muscle found only in the heart; cells are interconnected by intercalated discs.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-catalyst', term: 'Catalyst', definition: 'A substance that speeds up a chemical reaction by lowering activation energy without being consumed.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-cells', term: 'Cells', definition: 'The basic structural and functional unit of all living organisms.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-cns', term: 'Central Nervous System (CNS)', definition: 'Consists of the brain and spinal cord; the control center for the body\'s nervous activity.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-chromosome', term: 'Chromosome', definition: 'A structure made of tightly coiled DNA and proteins that carries genetic information; humans have 46.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-cytoplasm', term: 'Cytoplasm', definition: 'The gel-like fluid inside the cell that surrounds organelles and supports cellular processes.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-cytotoxic-t', term: 'Cytotoxic T Cells', definition: 'T lymphocytes (CD8+) that destroy infected or cancerous cells by direct killing.', unit: 'science', difficulty: 'hard', status: 'new', timesMissed: 0 },
  { id: 'fc-diffusion', term: 'Diffusion', definition: 'Passive movement of molecules from high to low concentration until equilibrium is reached.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-dna', term: 'DNA', definition: 'Deoxyribonucleic acid; double helix molecule that stores genetic information using base pairs (A-T, G-C).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-endocrine-gland', term: 'Endocrine Gland', definition: 'A ductless gland that secretes hormones directly into the bloodstream (e.g., thyroid, pancreas, adrenal).', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-enzyme', term: 'Enzyme', definition: 'A biological catalyst (usually a protein) that speeds up chemical reactions in living cells.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-epidermis', term: 'Epidermis', definition: 'The outermost layer of the skin; provides waterproofing and protection; contains no blood vessels.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-glomerulus', term: 'Glomerulus', definition: 'A ball of capillaries in the nephron where blood filtration begins.', unit: 'science', difficulty: 'hard', status: 'new', timesMissed: 0 },
  { id: 'fc-golgi', term: 'Golgi Apparatus', definition: 'Organelle that modifies, packages, and ships proteins and lipids to their destinations inside or outside the cell.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-hemoglobin', term: 'Hemoglobin', definition: 'Iron-containing protein in red blood cells that binds and transports oxygen throughout the body.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-homeostasis', term: 'Homeostasis', definition: 'The body\'s ability to maintain a stable internal environment (e.g., temperature, pH, blood pressure).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-hormone', term: 'Hormone', definition: 'A chemical messenger produced by an endocrine gland and released into the blood to regulate body functions.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-innate-defense', term: 'Innate Defense', definition: 'The body\'s non-specific, immediate first line of defense against all pathogens (skin, inflammation, fever).', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-insulin', term: 'Insulin', definition: 'Hormone produced by beta cells of the pancreas; lowers blood glucose by promoting cellular uptake of glucose.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-ion', term: 'Ion', definition: 'An atom or molecule with a net electrical charge due to gaining or losing electrons.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-isotopes', term: 'Isotopes', definition: 'Atoms of the same element with the same number of protons but different numbers of neutrons.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-lipids', term: 'Lipids', definition: 'Hydrophobic macromolecules including fats, oils, and waxes; store long-term energy; monomer is fatty acids + glycerol.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-meiosis', term: 'Meiosis', definition: 'Cell division that produces 4 genetically unique haploid cells (gametes) for sexual reproduction.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-mitosis', term: 'Mitosis', definition: 'Cell division that produces 2 genetically identical diploid cells for growth and repair.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-molecule', term: 'Molecule', definition: 'Two or more atoms bonded together; can be elements (O₂) or compounds (H₂O).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-mutation', term: 'Mutation', definition: 'A change in the DNA sequence that may alter protein structure and function.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-nephron', term: 'Nephron', definition: 'The functional unit of the kidney responsible for filtering blood and producing urine.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-osmosis', term: 'Osmosis', definition: 'Passive movement of water across a selectively permeable membrane from low to high solute concentration.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-passive-immunity', term: 'Passive Immunity', definition: 'Immunity acquired from antibodies made by another organism (e.g., maternal antibodies, antivenom).', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-passive-transport', term: 'Passive Transport', definition: 'Movement of molecules across a membrane without energy, from high to low concentration.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-pathogen', term: 'Pathogen', definition: 'A microorganism (bacteria, virus, fungus, parasite) that causes disease in a host.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-ph', term: 'pH', definition: 'A scale (0–14) measuring acidity or basicity; below 7 is acidic, 7 is neutral, above 7 is basic.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-phenotype', term: 'Phenotype', definition: 'The observable physical traits of an organism determined by its genotype and environment.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-plasma-membrane', term: 'Plasma Membrane', definition: 'The selectively permeable phospholipid bilayer that surrounds all cells and controls what enters and exits.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-punnett', term: 'Punnett Square', definition: 'A grid used to predict the possible genotype combinations of offspring from two parents.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-ribosome', term: 'Ribosome', definition: 'Organelle (in cytoplasm or on rough ER) where translation occurs — mRNA is read to assemble proteins.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-synapse', term: 'Synapse', definition: 'The gap between two neurons where neurotransmitters carry signals from one neuron to the next.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-transcription', term: 'Transcription', definition: 'The process of copying DNA into mRNA in the nucleus; first step of gene expression.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-translation', term: 'Translation', definition: 'The process of reading mRNA codons at the ribosome to build a protein; second step of gene expression.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-virus', term: 'Virus', definition: 'A non-living infectious agent that requires a host cell to replicate; not affected by antibiotics.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  // Math
  { id: 'fc-decimal', term: 'Decimal', definition: 'A number expressed in base-10 using a decimal point (e.g., 0.75 = 3/4).', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-denominator', term: 'Denominator', definition: 'The bottom number of a fraction; represents the total number of equal parts.', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-ratio', term: 'Ratio', definition: 'A comparison of two quantities by division, expressed as a:b or a/b.', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-rational-number', term: 'Rational Number', definition: 'A number that can be expressed as a fraction p/q where p and q are integers and q ≠ 0.', unit: 'math', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-rate-of-change', term: 'Rate of Change', definition: 'How much one quantity changes relative to another; slope of a line = Δy/Δx.', unit: 'math', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-integers', term: 'Integers', definition: 'The set of whole numbers and their negatives: …−3, −2, −1, 0, 1, 2, 3…', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-direct-variation', term: 'Direct Variation', definition: 'A relationship where y = kx; as x increases, y increases proportionally.', unit: 'math', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-conversion-factor', term: 'Conversion Factor', definition: 'A ratio used to convert one unit to another (e.g., 1 kg = 1,000 g; 1 mile = 5,280 feet).', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  // Reading
  { id: 'fc-bias', term: 'Bias', definition: 'A tendency to favor one perspective over another; can distort reasoning and conclusions in a text.', unit: 'reading', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-claim', term: 'Claim', definition: 'A statement the author presents as true and supports with evidence; the main argument.', unit: 'reading', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-conclusion', term: 'Conclusion', definition: 'A judgment or decision reached after analyzing evidence; or the final section of a text.', unit: 'reading', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-evidence', term: 'Evidence', definition: 'Facts, data, or examples used to support a claim or argument.', unit: 'reading', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-fact', term: 'Fact', definition: 'A statement that is objectively true and can be verified with evidence.', unit: 'reading', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-inference', term: 'Inference', definition: 'A conclusion drawn from evidence and reasoning rather than from explicit statements in the text.', unit: 'reading', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-bar-graph', term: 'Bar Graph', definition: 'A graph using rectangular bars of different heights or lengths to compare quantities across categories.', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-line-graph', term: 'Line Graph', definition: 'A graph using connected points to show how a variable changes over time.', unit: 'math', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-qualitative', term: 'Qualitative Data', definition: 'Descriptive, non-numerical data based on observations (e.g., color, texture, category).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-quantitative', term: 'Quantitative Data', definition: 'Numerical, measurable data that can be analyzed statistically (e.g., height, weight, temperature).', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-independent-var', term: 'Independent Variable', definition: 'The variable deliberately changed or manipulated by the researcher in an experiment.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-dependent-var', term: 'Dependent Variable', definition: 'The variable measured in an experiment; what changes in response to the independent variable.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  { id: 'fc-hypothesis', term: 'Scientific Hypothesis', definition: 'An educated, testable prediction or explanation about a scientific question based on prior knowledge.', unit: 'science', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-controlled-var', term: 'Controlled Variable', definition: 'A variable kept constant throughout an experiment to prevent it from influencing results.', unit: 'science', difficulty: 'medium', status: 'new', timesMissed: 0 },
  // English
  { id: 'fc-noun', term: 'Noun', definition: 'A word that names a person, place, thing, or idea (e.g., nurse, hospital, health).', unit: 'english', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-verb', term: 'Verb', definition: 'A word that expresses action or a state of being (e.g., administer, is, feel).', unit: 'english', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-conjunction', term: 'Conjunction', definition: 'A word that connects words, phrases, or clauses (e.g., and, but, or, because, although).', unit: 'english', difficulty: 'easy', status: 'new', timesMissed: 0 },
  { id: 'fc-sva', term: 'Subject-Verb Agreement', definition: 'Grammatical rule requiring that a verb match its subject in number (singular or plural).', unit: 'english', difficulty: 'medium', status: 'new', timesMissed: 0 },
];
