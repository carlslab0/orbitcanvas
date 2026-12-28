export const palettes = {
  Studio: {
    paper:'#f3f5ff', ink:'#161c40', muted:'#424970', accent:'#5045d6', tint:'#dce1ff',
    dark:'#131443', deep:'#302988', light:'#a9c5ff', pop:'#e1fc6f', font:'system-ui'
  },
  Editorial: {
    paper:'#fcf6eb', ink:'#311e22', muted:'#634950', accent:'#af382b', tint:'#f6dfd0',
    dark:'#381622', deep:'#793336', light:'#ffbfa2', pop:'#f8d065', font:'Georgia'
  },
  Botanical: {
    paper:'#f4f6e8', ink:'#103a30', muted:'#3d6155', accent:'#11705a', tint:'#d6e8ce',
    dark:'#062e28', deep:'#135b45', light:'#8dd3ac', pop:'#ffda66', font:'Georgia'
  },
  Midnight: {
    paper:'#11192c', ink:'#f8faff', muted:'#bdcce3', accent:'#1c647c', tint:'#b1c9f8',
    dark:'#090e22', deep:'#12344c', light:'#69dfda', pop:'#ffa689', font:'system-ui'
  },
  Harbor: {
    paper:'#f1f7f8', ink:'#112f40', muted:'#426070', accent:'#116489', tint:'#d1e8ef',
    dark:'#09293e', deep:'#164865', light:'#98d9ed', pop:'#f2d49b', font:'Verdana'
  },
  Graphite: {
    paper:'#fafaf8', ink:'#1c1e20', muted:'#51545a', accent:'#424951', tint:'#e4e6e5',
    dark:'#18191b', deep:'#36393c', light:'#c3cace', pop:'#e0eb9e', font:'Arial'
  },
  Sienna: {
    paper:'#fcf5ea', ink:'#382718', muted:'#6f503e', accent:'#9b491f', tint:'#f3dcc3',
    dark:'#362117', deep:'#68391f', light:'#f3bb91', pop:'#a2e3d3', font:'Trebuchet MS'
  },
  Plum: {
    paper:'#fbf6fa', ink:'#321e38', muted:'#674e6d', accent:'#813f71', tint:'#ebdcec',
    dark:'#29152f', deep:'#563356', light:'#dbbae8', pop:'#ffc199', font:'Times New Roman'
  }
};
export function designPalette(theme) {
  return {...(Object.hasOwn(palettes, theme) ? palettes[theme] : palettes.Studio)};
}
