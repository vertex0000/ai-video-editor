// One-click templates: a ready-made request to Claude and the shape of the video. They cost nothing extra; Claude gets
// the same single request, only with better instructions than most people would type.
const REAL = "Use only what is really said and seen in the video; make nothing up.";

export const JOBS = {
  reel: {
    name: "Reel", note: "Upright, fast, up to 60 seconds", aspect: "9:16",
    wish: `Make an Instagram Reel from this video. It is shown upright (9:16), so set look.focus to where the speaker is. Up to 60 seconds: open on the strongest sentence, cut greetings, pauses, repeats and whatever is not needed. Fast pace, big captions of 1 to 3 words, a zoom on strong words, a few icons, one or two short scenes, and light sounds. ${REAL}`,
  },
  ad: {
    name: "Ad", note: "Upright, 15 to 30 seconds, sells one thing", aspect: "9:16",
    wish: `Make a short ad from this video. It is shown upright (9:16), so set look.focus to where the speaker or the product is. 15 to 30 seconds, in this order as far as the video has it: the problem or a surprising line, the product, its best reasons, the price or offer if it is said, and what to do next as the ending. Clean look in one or two colours, prices and numbers as scenes, very little else. Keep the parts where the product is seen. ${REAL}`,
  },
  premium: {
    name: "Premium ad", note: "Upright, calm and clean, like the ads of big technology brands", aspect: "9:16",
    wish: `Make a premium ad from this video, in the manner of the adverts of the best technology brands. It is shown upright (9:16), so set look.focus to where the product or the person is, and set look.feel to "premium". 15 to 40 seconds: open on the product or the strongest short line, then one idea at a time, and close on the name or the last line with one thing to do. Soft, slow, smooth movement, a few plain words in sentence case, much empty space, black, white and one calm colour, soft music, almost no sound effects. Use two to four of the reveal, words, product, bento and shapes scenes, and a product card where the product is seen best. ${REAL}`,
  },
  plain: {
    name: "Only captions, cuts & transitions", note: "Your video as it is, tidy, with a designed caption style", aspect: undefined,
    wish: `Only captions, cuts and transitions, nothing else. Keep the whole content and its order; take out long pauses, false starts and repeats. Finished, professional captions. ${REAL}`,
  },
  podcast: {
    name: "Podcast clip", note: "Upright, one good moment, up to 90 seconds", aspect: "9:16",
    wish: `Make one podcast clip from this video. It is shown upright (9:16), so set look.focus to where the person who speaks most in it sits. Find the single best moment, one complete thought of 30 to 90 seconds that makes sense by itself, and cut everything before and after it. Calm edit: large easy-to-read captions with the key word coloured, no transitions inside the talk, at most one quote or number scene, hardly any sounds. Keep pauses that carry feeling. ${REAL}`,
  },
  youtube: {
    name: "YouTube video", note: "Wide, whole video, tidy cuts", aspect: "16:9",
    wish: `Make a YouTube video from this. It is shown wide (16:9). Keep the whole content and its order, and cut long pauses, false starts and repeats. Small clean captions low in the picture, a scene where a new topic, a list or a number comes, transitions only between topics, few sounds. ${REAL}`,
  },
};
