import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const site = process.argv[2] || '_site';
const dashboard = JSON.parse(await readFile(join(site, 'data/dashboard-summary-snapshot.json'), 'utf8'));
const prepost = dashboard.capacitySources?.prepost;
const output = join(site, 'data/prepost-sessions');
await mkdir(output, { recursive: true });

const sessionFields = ['sessionId', 'title', 'activityDate', 'status', 'targetParticipants'];
const summaryFields = [
  'preRespondents', 'postRespondents', 'preAvgPercent', 'postAvgPercent',
  'preQuestionCount', 'postQuestionCount', 'preMaxScore', 'postMaxScore',
  'preDemographics', 'postDemographics'
];
const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));
for (const source of prepost?.sessions || []) {
  if (!/^SESS-[\w-]+$/.test(source.sessionId)) continue;
  const session = pick(source, sessionFields);
  const summary = pick(source.summary || {}, summaryFields);
  const generatedAt = prepost.generatedAt || dashboard.snapshotGeneratedAt || dashboard.generatedAt;
  await writeFile(join(output, session.sessionId + '.json'), JSON.stringify({
    ok: true, source: 'snapshot', generatedAt, session, summary
  }) + '\n');
}
