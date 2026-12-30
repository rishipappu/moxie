/**
 * One thing to do to move the story on. `text` may hold links written [[place:Route 104]], [[gym:1]], [[item:HM01]] or [[mon:Snorlax]];
 * add |label to change the wording. `fights` name bosses as "Name" or "Name@part of the place". Levels come from the ROM.
 */
export interface Step { title: string; text: string; fights?: string[]; more?: string; only?: string }
export interface Guide { name: string; source?: { label: string; url: string }; note?: string; steps: Step[] }
