// Run with node --test tools/utopia-vote/lessons.test.cjs. No external services.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('compatible quorum, retries, withdrawal and owner announcements', () => {
  const data = {OWNER_CHAT_ID: '1000',lessonBot:'ClassBot', lessonProgram: JSON.stringify({
    intro:['Вводный','Intro'], ethics:['Этика','Ethics']
  })};
  const messages = [];
  const props = {
    getProperties: () => ({...data}),
    getProperty: key => data[key] ?? null,
    setProperty: (key,value) => { data[key] = value; },
    deleteProperty: key => { delete data[key]; }
  };
  const ctx = vm.createContext({PropertiesService:{getScriptProperties:()=>props},
    Utilities:{formatDate:()=> '12:00'}, console});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'Lessons.gs'),'utf8'),ctx);
  ctx.lessonSend = (id,text) => { messages.push({id,text}); return true; };
  const names = JSON.parse(data.lessonProgram);
  const act = (id, choice, key='intro') => ctx.handleLessonUpdate({callback_query:{
    message:{chat:{id,type:'private'}},data:'lesson:' + key + ':ru:' + choice
  }},props,names);
  const topic = () => ctx.publicLessons().topics.intro;
  const alerts = () => messages.filter(m => m.id === '1000' && m.text.includes('группа собрана'));
  for (let i=1;i<=6;i++) act(i,'phuket');
  for (let i=7;i<=10;i++) act(i,'online');
  assert.deepEqual([topic().phuket,topic().online,alerts().length],[6,4,0]);
  act(1,'phuket');
  act(1,'online','ethics');
  for (let i=7;i<=10;i++) act(i,'both');
  assert.deepEqual([topic().phuket,topic().online,alerts().length],[10,4,1]);
  act(10,'cancel');
  assert.equal(topic().phuket,9);
  act(10,'both');
  assert.equal(alerts().length,1);
  assert.equal(ctx.publicLessons().topics.ethics.online,1);
  const msg = (id, text) => ctx.handleLessonUpdate({message:{chat:{type:'private',id},text}},props,names);
  const meet = '/meet intro phuket | 2099-01-02T12:00+07:00 | Example hall | 0';
  msg(1,meet);
  msg(1000,meet.replace('| 0','| 26000'));
  assert.equal(topic().meeting,null);
  msg(1000,meet);
  assert.equal(topic().meeting.price,0);
  ctx.deliverLessons(props,names);
  const sent = messages.length;
  ctx.deliverLessons(props,names);
  assert.equal(messages.length,sent);
  assert.equal(messages.filter(m=>m.text.includes('Example hall') && m.id!=='1000').length,10);
  assert.doesNotMatch(JSON.stringify(ctx.publicLessons()),/join:|OWNER_CHAT_ID|lessonOffset/);
});
