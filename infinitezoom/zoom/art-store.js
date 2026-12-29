// Keep artwork out of localStorage. Only load the vectors for visible cards.
const temporary = new Map();

export async function openArtStore(key) {
  let db;
  function run(mode, action) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction(['cards','images'], mode);
      const request = action(tx.objectStore('cards'), tx.objectStore('images'));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  let saved;
  try {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(key + '.imports', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('cards', {keyPath:'id'});
        request.result.createObjectStore('images');
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        request.onsuccess = () => request.result.close();
        reject(Error('Storage blocked'));
      };
      request.onsuccess = () => resolve(request.result);
    });
    db.onversionchange = () => db.close();
    saved = await run('readonly', cards => cards.getAll());
  } catch {
    db?.close();
    return {
      temporary:true,
      saved:[...temporary.values()].map(entry => entry.card),
      read:id => temporary.get(id)?.image,
      add:(card, image) => temporary.set(card.id, {card,image}),
      remove:id => temporary.delete(id),
    };
  }
  return {
    saved,
    read:id => run('readonly', (_,images) => images.get(id)),
    add:(card, image) => run('readwrite', (cards,images) => {
      cards.add(card);
      images.add(image,card.id);
    }),
    remove:id => run('readwrite', (cards,images) => {
      cards.delete(id);
      images.delete(id);
    }),
    close:() => db.close(),
  };
}
