import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { adminPageParams, adminPageSlice } from '@/modules/content/domain/admin-pagination'
import { normalizePersonName } from '@/modules/cinema/domain/people'
import { personProfileInput, PersonProfileError } from '@/modules/cinema/domain/person-profile'
import { latinDigits } from '@/shared/text/digits'

const profile = { id:true, name:true, nameEn:true, imdbId:true, normalizedName:true, bio:true, image:true, imageLocked:true, profileVersion:true, mergedIntoId:true } as const
const publicCreditTitle = () => ({ status: 'PUBLISHED', publishedAt: { lte: new Date() }, audienceGroups: '' })
export async function adminPeople(params: URLSearchParams) {
  let pagination: ReturnType<typeof adminPageParams>
  try { pagination=adminPageParams(params) } catch { throw new PersonProfileError('جست‌وجو یا صفحه‌بندی معتبر نیست') }
  const {size,page,query}=pagination,role=params.get('role') || ''
  if (role && !['CAST','DIRECTOR','PRODUCER','uncredited'].includes(role)) throw new PersonProfileError('نوع عوامل معتبر نیست')
  const rawId = latinDigits(query).replace(/^#/, '')
  const id = Number(rawId), q = normalizePersonName(query)
  const exact: Prisma.CinemaPersonWhereInput | undefined =
    /^\d+$/.test(rawId) && id > 0 && id <= 2_147_483_647 ? { OR: [{ id }, { aliases: { some: { id } } }] }
      : /^nm\d{7,12}$/.test(q) ? { OR: [{ imdbId: q }, { aliases: { some: { imdbId: q } } }] } : undefined
  const matchingNames = { OR: [{ normalizedName: { contains: q } }, { displayNameKey: { contains: q } }, { normalizedNameEn: { contains: q } }] }
  const where: Prisma.CinemaPersonWhereInput = {
    mergedIntoId: null,
    ...(q ? exact ?? { OR: [...matchingNames.OR, { aliases: { some: matchingNames } }] } : {}),
    ...(role === 'uncredited' ? { credits: { none: {} } } : role ? { credits: { some: { role } } } : {}),
  }
  const info = params.get('info'), photo = params.get('photo'), credits = params.get('credits')
  if (info === 'image' || info === 'bio') where[info] = ''
  if (photo === 'locked' || photo === 'open') where.imageLocked = photo === 'locked'
  const publicTitle = publicCreditTitle()
  if (credits === 'public') where.AND = [{ credits: { some: { title: publicTitle } } }]
  if (credits === 'none-public') where.AND = [{ credits: { none: { title: publicTitle } } }]
  const orderBy: Prisma.CinemaPersonOrderByWithRelationInput[] = params.get('sort') === 'credits'
    ? [{ credits: { _count: 'desc' } }, { id: 'desc' }] : [{ id: 'desc' }]
  return db.$transaction(async tx => {
    const total = await tx.cinemaPerson.count({ where })
    const slice = adminPageSlice(total, page, size)
    const rows = await tx.cinemaPerson.findMany({
      where, skip: slice.skip, take: slice.take, orderBy,
      select: { id: true, name: true, nameEn: true, image: true, imageLocked: true, credits: { select: { role: true } },
        _count: { select: { credits: { where: { title: publicTitle } } } },
      },
    })
    const people = rows.map(({ credits, _count, ...person }) => ({
      ...person, roles: [...new Set(credits.map(credit => credit.role))], creditCount: credits.length, publicCredits: _count.credits,
    }))
    return { people, total, page: slice.page, pages: slice.pages, limit: size }
  }, { isolationLevel: 'RepeatableRead' })
}
/**
 * The title form's people picker: canonical profiles whose name (or a merged alias) contains the query, the most
 * credited first, at most 12, with the roles they already have. Names only; nothing private about a person. An author
 * (authorId) sees people of published titles and of the titles they created, not names only on others' drafts.
 */
export async function suggestPeople(params: URLSearchParams, authorId: number | null = null) {
  const q=normalizePersonName(params.get('q')||'').slice(0,60)
  if(q.length<2)return {people:[]}
  const rows=await db.cinemaPerson.findMany({
    where:{mergedIntoId:null,AND:[
      {OR:[{normalizedName:{contains:q}},{displayNameKey:{contains:q}},{normalizedNameEn:{contains:q}},{aliases:{some:{OR:[{normalizedName:{contains:q}},{displayNameKey:{contains:q}}]}}}]},
      ...(authorId?[{credits:{some:{title:{OR:[{status:'PUBLISHED'},{createdById:authorId}]}}}}]:[]),
    ]},
    orderBy:[{credits:{_count:'desc'}},{id:'asc'}],take:12,
    select:{id:true,name:true,image:true,credits:{select:{role:true},take:60}},
  })
  const people=rows.map(({credits,...person})=>({...person,roles:[...new Set(credits.map(credit=>credit.role))]}))
  // One artist across the sections («چهره‌ها»): a singer not yet in cinema is offered too; picked, the credit's name makes
  // their cinema record and the same name joins them into one person. A section author keeps the narrower list.
  if(authorId||people.length>=12)return {people}
  const known=new Set(people.map(person=>normalizePersonName(person.name)))
  const typed=params.get('q')?.trim().slice(0,60)||q
  const singers=await db.musicArtist.findMany({where:{mergedIntoId:null,AND:[{OR:[{name:{contains:typed}},{nameEn:{contains:typed,mode:'insensitive'}}]},{OR:[{celebrity:{is:null}},{celebrity:{is:{cinemaPersonId:null}}}]}]},orderBy:[{name:'asc'},{id:'asc'}],take:12-people.length,select:{id:true,name:true,image:true}}).catch(()=>[])
  return {people:[...people,...singers.filter(artist=>!known.has(normalizePersonName(artist.name))).map(artist=>({id:-artist.id,name:artist.name,image:artist.image,roles:['SINGER']}))]}
}
export async function adminPerson(id: number) {
  const person=await db.cinemaPerson.findUnique({where:{id},select:{...profile,credits:{orderBy:{id:'asc'},take:101,select:{id:true,role:true,character:true,title:{select:{id:true,title:true,slug:true,status:true,publishedAt:true,kind:true}}}}}})
  if (!person) throw new PersonProfileError('پروفایل پیدا نشد',404)
  const publicCredits=await db.cinemaCredit.count({where:{personId:id,title:publicCreditTitle()}})
  return {...person,credits:person.credits.slice(0,100),moreCredits:person.credits.length>100,publicCredits}
}
/** HTTP guard owns authority; atomic audit callback and version claim share this transaction. */
export async function savePerson(input: Record<string,unknown>,audit: (tx:Prisma.TransactionClient,id:number,created:boolean)=>Promise<unknown>, client?: Prisma.TransactionClient) {
  const data=personProfileInput(input),id=input.id
  if(id!==undefined && (!Number.isSafeInteger(id)||Number(id)<=0))throw new PersonProfileError('شناسه معتبر نیست')
  if(id!==undefined && (!Number.isSafeInteger(input.profileVersion)||Number(input.profileVersion)<0))throw new PersonProfileError('نسخهٔ فرم معتبر نیست؛ پروفایل را دوباره باز کنید')
  const write = async (tx: Prisma.TransactionClient) => {
    let person
    if(id===undefined)person=await tx.cinemaPerson.create({data:{...data,normalizedName:normalizePersonName(data.name)},select:profile})
    else {
      const changed=await tx.cinemaPerson.updateMany({where:{id:Number(id),mergedIntoId:null,profileVersion:Number(input.profileVersion)},data:{...data,profileVersion:{increment:1}}})
      if(!changed.count){if(!await tx.cinemaPerson.findUnique({where:{id:Number(id)},select:{id:true}}))throw new PersonProfileError('پروفایل پیدا نشد',404);throw new PersonProfileError('پروفایل هم‌زمان تغییر کرده است؛ نسخهٔ تازه را باز کنید',409)}
      person=await tx.cinemaPerson.findUniqueOrThrow({where:{id:Number(id)},select:profile})
    }
    await audit(tx,person.id,id===undefined)
    return person
  }
  try {return await (client ? write(client) : db.$transaction(write))}catch(error){if((error as {code?:string}).code==='P2002')throw new PersonProfileError('این شخص از قبل ثبت شده است؛ پروفایل موجود را جست‌وجو کنید',409);throw error}
}
