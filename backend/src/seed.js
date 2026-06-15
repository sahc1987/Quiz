// Seeds an admin user, a demo user, and a sample multiple-answer quiz.
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from './db.js';

async function main() {
  const adminHash = await bcrypt.hash('admin123', 10);
  const userHash = await bcrypt.hash('user123', 10);

  const { rows: adminRows } = await pool.query(
    `INSERT INTO users (username, email, password_hash, role)
     VALUES ('admin', 'admin@example.com', $1, 'admin')
     ON CONFLICT (username)
       DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'admin'
     RETURNING id`,
    [adminHash]
  );
  const adminId = adminRows[0].id;
  console.log('✓ Admin user ready  (username: admin / password: admin123)');

  const { rows: userRows } = await pool.query(
    `INSERT INTO users (username, email, password_hash, role)
     VALUES ('user', 'user@example.com', $1, 'user')
     ON CONFLICT (username) DO UPDATE SET username = EXCLUDED.username
     RETURNING id`,
    [userHash]
  );
  const demoUserId = userRows[0].id;
  console.log('✓ Demo user ready   (username: user  / password: user123)');

  const { rows: existing } = await pool.query('SELECT 1 FROM quizzes LIMIT 1');
  if (existing.length > 0) {
    console.log('• Quizzes already exist — skipping sample quiz');
    await pool.end();
    return;
  }

  const samples = [
    {
      title: 'Programming Basics',
      topic: 'Programming',
      time_limit_seconds: 60, // 1-minute countdown to demo the timer
      description:
        'A short demo quiz. Some questions have more than one correct answer — select all that apply.',
      questions: [
        {
          text: 'Which of the following are programming languages? (select all)',
          options: [
            { text: 'TypeScript', is_correct: true },
            { text: 'Python', is_correct: true },
            { text: 'HTML', is_correct: false },
            { text: 'Rust', is_correct: true },
          ],
        },
        {
          text: 'Which of these are JavaScript runtimes? (select all)',
          options: [
            { text: 'Node.js', is_correct: true },
            { text: 'Deno', is_correct: true },
            { text: 'Django', is_correct: false },
            { text: 'Bun', is_correct: true },
          ],
        },
      ],
    },
    {
      title: 'World Geography',
      topic: 'Geography',
      description: 'Test your knowledge of capitals and continents.',
      questions: [
        {
          text: 'What is the capital of France?',
          options: [
            { text: 'Berlin', is_correct: false },
            { text: 'Paris', is_correct: true },
            { text: 'Madrid', is_correct: false },
            { text: 'Rome', is_correct: false },
          ],
        },
        {
          text: 'Which of these are countries in Asia? (select all)',
          options: [
            { text: 'Japan', is_correct: true },
            { text: 'Brazil', is_correct: false },
            { text: 'Thailand', is_correct: true },
            { text: 'Egypt', is_correct: false },
          ],
        },
      ],
    },
    {
      title: 'Color Theory',
      topic: 'Art',
      description: 'A quick quiz about colors.',
      questions: [
        {
          text: 'Which of these are primary colors? (select all)',
          options: [
            { text: 'Red', is_correct: true },
            { text: 'Green', is_correct: false },
            { text: 'Blue', is_correct: true },
            { text: 'Yellow', is_correct: true },
          ],
        },
      ],
    },
  ];

  await withTransaction(async (client) => {
    for (const sample of samples) {
      const { rows } = await client.query(
        `INSERT INTO quizzes (title, description, topic, time_limit_seconds, is_published, created_by)
         VALUES ($1, $2, $3, $4, true, $5) RETURNING id`,
        [
          sample.title,
          sample.description,
          sample.topic,
          sample.time_limit_seconds || 0,
          adminId,
        ]
      );
      const quizId = rows[0].id;
      // Assign each sample quiz to the demo user so the demo works out of the box.
      await client.query(
        `INSERT INTO quiz_assignments (quiz_id, user_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [quizId, demoUserId]
      );
      for (let qi = 0; qi < sample.questions.length; qi++) {
        const q = sample.questions[qi];
        const { rows: qr } = await client.query(
          `INSERT INTO questions (quiz_id, text, position)
           VALUES ($1, $2, $3) RETURNING id`,
          [quizId, q.text, qi]
        );
        const questionId = qr[0].id;
        for (let oi = 0; oi < q.options.length; oi++) {
          const o = q.options[oi];
          await client.query(
            `INSERT INTO options (question_id, text, is_correct, position)
             VALUES ($1, $2, $3, $4)`,
            [questionId, o.text, o.is_correct, oi]
          );
        }
      }
    }
  });
  console.log(`✓ ${samples.length} sample quizzes created`);
  await pool.end();
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
