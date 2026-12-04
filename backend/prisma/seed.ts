import 'dotenv/config';
import { PrismaClient,TaskStatus,Priority } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db=new PrismaClient();
async function seed(){
  const email=process.env.SEED_EMAIL;const password=process.env.SEED_PASSWORD;
  if(!email||!password||password.length<10)throw new Error('Set SEED_EMAIL and a SEED_PASSWORD of at least 10 characters.');
  if(await db.user.findUnique({where:{email}})){console.log('Seed account already exists; no data changed.');return;}
  const hashed=await bcrypt.hash(password,12);
  await db.$transaction(async tx=>{
    const roles=await Promise.all(['ADMIN','MANAGER','EMPLOYEE'].map(name=>tx.role.upsert({where:{name},update:{},create:{name}})));
    const org=await tx.organization.create({data:{name:'Acme Studio'}});
    const names=['Alex Morgan','Sophie Chen','James Wilson','Olivia Parker','Noah Williams','Emma Davis'];
    const users=[];for(let i=0;i<names.length;i++){users.push(await tx.user.create({data:{name:names[i],email:i===0?email:names[i].toLowerCase().replace(' ','.')+'@taskflow.local',password:hashed,verified:true,memberships:{create:{organizationId:org.id,roleId:roles[i===0?0:i===1?1:2].id}}}}));}
    await tx.team.create({data:{name:'Product & Design',department:'Product',organizationId:org.id,members:{create:users.map(u=>({userId:u.id}))}}});
    const definitions=[['Website redesign','WEB','#7871e8','A more thoughtful home for our brand. Reimagining our website from the first click to the final conversion.'],['Mobile app launch','APP','#52a497','The next chapter of our product, designed to go wherever our customers do.'],['Design system','DSN','#d69a5d','A shared visual language that makes every experience feel connected.'],['Marketing campaign','MKT','#7f9dcc','Bringing our story to the right people, in all the right places.']];
    const titles=[['Audit existing website pages','Define information architecture','Design homepage explorations','Build responsive navigation','Create product page wireframes','Implement design tokens','Review accessibility standards','Set up performance monitoring','Design contact form','Build pricing page','Write launch announcement','QA across browsers'],['Map onboarding journey','Design welcome screens','Build authentication flow','Integrate push notifications','Create app store assets','Test offline experience','Polish loading states','Release beta build'],['Define color palette','Create typography scale','Build button components','Document spacing guidelines','Design input components','Publish component library'],['Plan campaign strategy','Write email sequence','Design social templates','Create landing page','Set up conversion tracking','Review campaign assets']];
    const states:TaskStatus[]=['COMPLETED','COMPLETED','IN_PROGRESS','IN_PROGRESS','IN_REVIEW','COMPLETED','TODO','BACKLOG','IN_PROGRESS','TODO','BACKLOG','COMPLETED'];
    const priorities:Priority[]=['MEDIUM','HIGH','HIGH','MEDIUM','MEDIUM','LOW','URGENT','LOW'];
    const now=new Date();
    const labels=await Promise.all(['Design','Development','Research','Marketing'].map((name,i)=>tx.label.create({data:{name,color:definitions[i][2],organizationId:org.id}})));
    for(let p=0;p<definitions.length;p++){
      const [name,key,color,description]=definitions[p];
      const project=await tx.project.create({data:{name,key,color,description,organizationId:org.id,startDate:new Date(now.getFullYear(),now.getMonth()-2,1),endDate:new Date(now.getTime()+(14+p*7)*86400000),members:{create:users.slice(0,4).map((u,i)=>({userId:u.id,isManager:i<2}))}}});
      for(let i=0;i<titles[p].length;i++){
        const status=states[(i+p)%states.length];const created=new Date(now.getFullYear(),now.getMonth()-(i%6),Math.min(i+2,25));
        const task=await tx.task.create({data:{title:titles[p][i],description:'Bring a clear, considered approach to this deliverable. Coordinate with the team, document decisions, and share your work for feedback before moving to review.',projectId:project.id,status,priority:priorities[(i+p)%priorities.length],position:i*1000,assigneeId:users[(i+p)%users.length].id,dueDate:new Date(now.getTime()+(i-3+p)*86400000),estimatedHours:[4,6,8,12,3][i%5],actualHours:status==='COMPLETED'?4:1,createdAt:created,completedAt:status==='COMPLETED'?new Date(created.getTime()+3*86400000):null,labels:{create:{labelId:labels[p%4].id}},subtasks:{create:[{title:'Align on requirements',completed:true},{title:'Share first draft',completed:status==='COMPLETED'},{title:'Review and sign off',completed:status==='COMPLETED'}]}}});
        if(i<3){await tx.comment.create({data:{taskId:task.id,userId:users[(i+1)%users.length].id,content:'Looking good so far! Let’s walk through the details in our next team sync.'}});await tx.activityLog.create({data:{organizationId:org.id,userId:users[(i+1)%users.length].id,action:`${status==='COMPLETED'?'completed':'updated'} ${task.title}`,entityId:task.id,createdAt:new Date(now.getTime()-(p*3+i)*1800000)}});}
      }
      await tx.milestone.createMany({data:[{projectId:project.id,title:'Design handoff',dueDate:new Date(now.getTime()+(4+p)*86400000)},{projectId:project.id,title:'Launch day',dueDate:new Date(now.getTime()+(14+p*7)*86400000)}]});
    }
    await tx.notification.create({data:{organizationId:org.id,userId:users[0].id,title:'Welcome to your workspace',message:'Your projects, people, and progress. All in one place.'}});
    await tx.notification.create({data:{organizationId:org.id,userId:users[0].id,title:'Your team is ready',message:'Product & Design has 6 members. Take a look at the team workload.'}});
  },{timeout:60000});
  console.log('SprintOS workspace seeded successfully. Sign in using SEED_EMAIL and SEED_PASSWORD.');
}
seed().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.$disconnect());
