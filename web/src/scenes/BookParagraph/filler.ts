// Original filler prose written for this project (not quoted from any book).
const FILLER = `The ferry left at seven, and by then the harbour had already decided what kind of day it would be.
Gulls argued over bread crusts by the ticket booth while the café owner chalked the soup of the day onto a board that leaned against the window.
Somewhere up the hill a radio sat between two stations, and nobody seemed to mind.
The librarian opened the shutters one by one, counting them under her breath as she always did.
A boy on a bicycle balanced a stack of newspapers that was clearly too tall for him.
Fog sat low over the water, thinning slowly as the sun found the roofs of the warehouses.
A dog slept in the exact centre of the square, and the delivery van drove patiently around it.
On the bench by the fountain, two old friends were halfway through an argument they had started thirty years ago.
The baker propped the door open with a sack of flour so the smell could do the advertising.
Every clock in the watchmaker's window showed a slightly different time, which he insisted was deliberate.
Laundry lines crossed the narrow streets like handwriting nobody had bothered to finish.
By noon the tide had turned, the fog had gone, and the town pretended it had never been anything but bright.
A tram rattled past the post office, ringing its bell at no one in particular.
The man who sold maps kept his best ones under the counter, for customers who asked the right questions.
Pigeons gathered on the statue of a mayor whose name had worn off the plaque decades ago.
In the afternoon the schoolchildren raced the shadows home, and the shadows usually won.`;

export const SENTENCES: readonly string[] = FILLER.split("\n");

/** `count` sentences starting at `offset`, wrapping around. */
export function sentences(offset: number, count: number): string {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(SENTENCES[(offset + i) % SENTENCES.length] ?? "");
  return out.join(" ");
}
