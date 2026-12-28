// Each story approach has three angles. Keep the question and its
// sequence together so the preview and provider instructions agree.
// A three-slide talk uses beats 1, 5 and 8. Four slides use 1, 3, 6 and 8.
const arcs = {
  pitch:[
    {angle:'a recurring friction',beats:[
      'name the opportunity','show who feels it','pinpoint the obstacle','consider an alternative',
      'propose a change','weigh the cost','test the assumption','ask for a decision',
    ]},
    {angle:'the cost of waiting',beats:[
      'name the decision at hand','give the best reason to wait','show what delay could cost','identify who would pay the price',
      'compare acting now with waiting','propose a way to limit the cost','weigh the risk of moving too soon','ask for a commitment on timing',
    ]},
    {angle:'the smallest useful test',short:{
      3:[0,4,7],4:[0,4,6,7],5:[0,2,4,6,7]
    },beats:[
      'name the assumption behind the proposal','explain why it matters','choose one observable sign of success','consider what else could explain it',
      'design the smallest useful test','show how to measure success in a trial','define when to stop or expand','seek approval for a limited trial',
    ]},
  ],
  explain:[
    {angle:'one surprising property',beats:[
      'pose a concrete puzzle','invite a prediction','isolate the moving parts','trace one connection',
      'show the mechanism','check a misconception','apply it elsewhere','answer the puzzle',
    ]},
    {angle:'a common misunderstanding',beats:[
      'question a familiar assumption','show why it seems plausible','give a counterexample','pinpoint the reasoning error',
      'explain the overlooked distinction','state a more precise rule','test the rule on a new case','correct the original assumption',
    ]},
    {angle:'a practical application',beats:[
      'pose a practical choice','identify the main constraint','introduce the guiding principle','pick out the relevant details',
      'apply the principle to the choice','compare the likely outcomes','show when the choice would change','justify a recommendation',
    ]},
  ],
  journey:[
    {angle:'one place over time',beats:[
      'start in a specific place or moment','set a constraint','follow a change','show what it disrupts',
      'reach a turning point','trace its consequences','revisit the starting point','show what changed',
    ]},
    {angle:'a choice and its consequences',beats:[
      'present a choice','identify who must decide','weigh the options','highlight the deciding factor',
      'reveal the decision','show the chosen path in action','trace the effects on those involved','link the outcome to the choice',
    ]},
    {angle:'the path of one object',beats:[
      'introduce one object at its origin','pick a detail to follow','trace the first leg of its route','explain how the object travels',
      'show a stop along the way','follow it to its destination','look for traces of the journey','compare its destination with its origin',
    ]},
  ],
  investigate:[
    {angle:'a gap in the evidence',beats:[
      'ask a testable question','offer a hypothesis','examine a clue','consider a rival explanation',
      'weigh the evidence','test the limits','identify an unknown','give a qualified answer',
    ]},
    {angle:'an apparent contradiction',beats:[
      'pair two seemingly conflicting claims','pinpoint the disagreement','compare the definitions','check the time frames',
      'check the assumptions behind each claim','apply both claims to the same case','isolate any remaining disagreement','judge whether the conflict is real',
    ]},
    {angle:'the strongest available clue',beats:[
      'lead with the strongest clue','trace it to its source','explain why it carries weight','separate observation from inference',
      'test the most plausible interpretation','look for counterevidence','propose a way to verify the clue','state what the clue supports',
    ]},
  ],
  workshop:[
    {angle:'a common mistake',beats:[
      'set a hands-on goal','gather what is needed','demonstrate a first move','ask for a prediction',
      'give a short exercise','check for a common error','offer a variation','let learners check their work',
    ]},
    {angle:'one repeatable technique',beats:[
      'introduce a recurring task','show a finished example','demonstrate the full technique','highlight a cue for each step',
      'guide a practice round','repeat with fewer prompts','change one condition','try the technique unaided',
    ]},
    {angle:'a self-check',beats:[
      'present a sample for review','ask for an initial verdict','define one observable criterion','show two contrasting results',
      'demonstrate a simple check','let learners assess the sample','practice correcting a flaw','check your own work',
    ]},
  ],
  debate:[
    {angle:'a shared goal',beats:[
      'frame a genuine choice','agree on a criterion','make the first case','challenge its premise',
      'compare both options fairly','test the strongest objection','weigh a trade-off','state when each option fits',
    ]},
    {angle:'a hard constraint',beats:[
      'name the limit both options must respect','explain why the limit matters','test the first option against the limit','look for room to adapt',
      'compare what each option can deliver','test the second option against the same limit','weigh the necessary compromises','identify which options remain feasible',
    ]},
    {angle:'the strongest objection on each side',beats:[
      'introduce the two competing claims','find what each claim depends on','raise the strongest objection to the first claim','give the first side a chance to reply',
      'compare the weak points on both sides','raise the strongest objection to the second claim','weigh the best reply from each side','judge which arguments still hold',
    ]},
  ],
};

export function storyBeats({narrative,variation,angleIndex=variation%3},count) {
  const {angle,beats,short} = arcs[narrative][angleIndex];
  // Preserve the decision threshold before requesting a trial, even in a short pitch.
  if (short?.[count]) return {angle,beats:short[count].map(i=>beats[i])};
  const sequence = Array.from({length:count},(_,i)=>beats[Math.round(i*(beats.length-1)/Math.max(count-1,1))]);
  return {beats:sequence,angle};
}
