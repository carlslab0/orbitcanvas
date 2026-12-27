// node examples/water-cycle.mjs de > Wasserkreislauf.orbit
if (process.argv[2] === 'de') {
  Object.defineProperty(globalThis,'navigator',{value:{languages:['de-DE']},configurable:true});
}
const { waterCycle } = await import('../web/ui/water-cycle.js');
console.log(JSON.stringify(waterCycle()));
