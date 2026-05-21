import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main(){
  await prisma.trend.createMany({data:[
    {keyword:'JEE 2026 strategy', niche:'JEE', source:'manual', viralScore:74, competitionScore:58},
    {keyword:'NEET topper routine', niche:'NEET', source:'manual', viralScore:81, competitionScore:62}
  ]});
}
main().finally(()=>prisma.$disconnect());
