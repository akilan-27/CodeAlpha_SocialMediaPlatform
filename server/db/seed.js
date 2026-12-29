import bcrypt from 'bcryptjs';
import { openDatabase } from './database.js';

const profiles = [
  ['maya', 'Maya Iyer', 'Building accessible design systems in Chennai.', '#6341d8'],
  [
    'arun',
    'Arun Roy',
    'Data engineering, Python and a growing collection of keyboards.',
    '#17715b',
  ],
  ['zoe', 'Zoe Chen', 'Learning JavaScript through small projects.', '#b43961'],
  ['dev', 'Dev Patel', 'Backend developer. I like finding the edge cases.', '#2c5fa6'],
  ['nila', 'Nila Joseph', 'Maps, transit data and open source.', '#a5541d'],
];
const stories = [
  [
    0,
    'Design',
    'A small win today. Our signup form finally works with the keyboard alone. The last issue was focus getting lost after a validation error.',
    'How did you test the error summary?',
    'Focusing the first invalid field helped on my form.',
  ],
  [
    1,
    'Data',
    'A daily import started counting the same passenger twice. The raw files were fine. A join on station name instead of station ID was the culprit.',
    'I hit the same problem with cities in two different states.',
    'Adding a row count check after joins is worth it.',
  ],
  [
    3,
    'Backend',
    'I use a temporary SQLite file for each test run. It lets me check persistence without resetting my development database.',
    'I like that this also tests the schema setup.',
    'Do you clean up the file after each suite?',
  ],
  [
    2,
    'Projects',
    'My first browser extension saves the URLs of articles I want to revisit. Next up is grouping them by topic.',
    'I would love a reading time filter.',
    'A keyboard shortcut for saving the current tab would be handy.',
  ],
  [
    4,
    'Data',
    'Does anyone know a good way to show delays on a transit map without relying on red and green?',
    'Try varying the line pattern as well as the colour.',
    'A short label in minutes would help too.',
  ],
  [
    0,
    'Design',
    'The empty state on our search page now shows the active filters and a clear button. It saved people a trip back to the settings page.',
    'That is a nice way to make a dead end useful.',
    'We did something similar for saved searches.',
  ],
  [
    2,
    'General',
    'Today I explained a bug to a friend and found the fix halfway through the explanation. I should write out my assumptions more often.',
    'My best debugging tool is a blank sheet of paper.',
    'Explaining it out loud works so well.',
  ],
  [
    3,
    'Backend',
    'What happens when two people buy the last notebook at the same time? I wrote a test for it and found a missing stock check.',
    'Did you put the stock check in the update query?',
    'I added a regression test after seeing this.',
  ],
  [
    1,
    'Data',
    'Our dashboard loads much faster after indexing the date column. The query plan showed a table scan for every refresh.',
  ],
  [
    4,
    'Projects',
    'I made a small tool that turns a week of bus arrival times into a chart. The Monday morning route has the biggest gap between scheduled and actual arrivals.',
  ],
  [
    2,
    'Projects',
    'I shipped my first offline reading list. The trickiest part was showing which articles were still waiting to download.',
  ],
  [
    0,
    'Design',
    'Try navigating your last project without a mouse. I found three places where the focus indicator disappeared, including the button I use most.',
  ],
];
export const demoPassword = 'OrbitDemo!27';
export function seed(db) {
  db.transaction(() => {
    if (db.prepare("SELECT 1 FROM seed_history WHERE name='community-v1'").get()) return;
    const ids = profiles.map(
      ([name, display, bio, color]) =>
        db
          .prepare(
            'INSERT INTO users(username,display_name,email,password_hash,bio,avatar_color) VALUES(?,?,?,?,?,?)',
          )
          .run(name, display, name + '@example.com', bcrypt.hashSync(demoPassword, 12), bio, color)
          .lastInsertRowid,
    );
    const follow = db.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)');
    for (const [a, b] of [
      [0, 1],
      [1, 0],
      [1, 4],
      [2, 0],
      [2, 3],
      [3, 2],
      [4, 0],
      [4, 1],
      [4, 3],
    ])
      follow.run(ids[a], ids[b]);
    const post = db.prepare('INSERT INTO posts(user_id,content,topic,created_at) VALUES(?,?,?,?)');
    const comment = db.prepare(
      'INSERT INTO comments(post_id,user_id,content,created_at) VALUES(?,?,?,?)',
    );
    const like = db.prepare('INSERT INTO likes(post_id,user_id) VALUES(?,?)');
    const date = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
    const now = Date.now();
    stories.forEach(([author, topic, body, ...replies], i) => {
      const time = now - ((stories.length - 1 - i) * 160 + 15) * 60000;
      const id = post.run(ids[author], body, topic, date(time)).lastInsertRowid;
      replies.forEach((msg, j) =>
        comment.run(id, ids[(author + j + 1) % 5], msg, date(time + (j + 1) * 300000)),
      );
      for (let j = 1; j <= 1 + (i % 3); j++) like.run(id, ids[(author + j) % 5]);
    });
    db.prepare('INSERT INTO seed_history VALUES(?)').run('community-v1');
  }).immediate();
  return db
    .prepare(
      `SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM posts) posts,
   (SELECT count(*) FROM comments) comments,(SELECT count(*) FROM likes) likes,(SELECT count(*) FROM follows) follows`,
    )
    .get();
}
if (import.meta.main) {
  const db = openDatabase();
  try {
    if (process.env.NODE_ENV === 'production')
      console.log('Schema initialized. Skipping demo accounts in production.');
    else console.log('Orbit seed', seed(db));
  } finally {
    db.close();
  }
}
