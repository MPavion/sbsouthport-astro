import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const opt = z.string().optional().nullable();

const listings = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/listings' }),
  schema: z.object({
    name: z.string(),
    status: z.enum(['live', 'hidden', 'closed']).default('live'),
    tagline: opt,
    description: opt,
    categories: z.array(z.string().nullable()).default([]),
    address: opt,
    postcode: opt,
    lat: opt,
    lng: opt,
    phone: opt,
    email: opt,
    website: opt,
    facebook: opt,
    instagram: opt,
    twitter: opt,
    linkedin: opt,
    youtube: opt,
    hours: z.record(z.string().nullable()).optional().nullable(),
    image: opt,
    importedPhoto: opt,
    importedPhotoApproved: z.boolean().default(false),
    companyNumber: opt,
    claimVerifiedBy: opt,
    claimedAt: opt,
    claimed: z.boolean().default(false),
    soleTrader: z.boolean().default(false),
    publicPlace: z.boolean().default(false),
    messagesOptOut: z.boolean().optional().nullable(),
    paidUntil: opt,
    featured: z.boolean().default(false),
    source: opt,
    lastChecked: opt,
    addedAt: opt,
    organisationType: opt,
    emailSource: opt,
    emailStatus: opt,
    websiteStatus: opt,
    contactFormUrl: opt,
    mobile: opt,
    contactName: opt,
    newsFeedUrl: opt,
    latestNews: z.array(z.object({ title: z.string(), url: z.string(), date: opt })).optional().nullable(),
    ownerNews: z.array(z.object({ title: z.string(), date: opt, text: opt, link: opt })).optional().nullable(),
    team: z.array(z.object({ name: z.string(), role: opt })).optional().nullable(),
    contactRole: opt,
    contactSource: opt,
    officers: opt,
    extraPhones: opt,
    enrichedAt: opt,
    vatNumber: opt,
    vatStatus: opt,
    vatCheckedAt: opt,
    duplicateOf: opt,
    registeredOfficeOnly: z.boolean().optional().nullable(),
    basedIn: opt,
    reviewLinks: z.array(z.object({ site: z.string(), url: z.string() })).optional().nullable(),
  }),
});

const categories = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/categories' }),
  schema: z.object({ name: z.string(), intro: opt, mergedInto: opt }),
});

const posts = defineCollection({
  loader: glob({ pattern: '*.mdoc', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    excerpt: opt,
    sourceUrl: opt,
    draft: z.boolean().default(false),
  }),
});

// What's On: events and community groups. Submissions arrive as 'pending' and only show once set to 'live' in the admin.
const status = z.enum(['pending', 'live', 'hidden']).default('live');

const events = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/events' }),
  schema: z.object({
    title: z.string(),
    status,
    group: opt,
    organiser: opt,
    category: z.string().default('other'),
    audience: z.array(z.string()).default([]),
    summary: opt,
    description: opt,
    date: opt,
    endDate: opt,
    startTime: opt,
    endTime: opt,
    repeat: z.string().default('none'),
    repeatUntil: opt,
    skipDates: z.array(z.string().nullable()).optional().nullable(),
    venue: opt,
    address: opt,
    postcode: opt,
    cost: opt,
    website: opt,
    contactEmail: opt,
    contactPhone: opt,
    source: opt,
    submittedAt: opt,
  }),
});

const groups = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/groups' }),
  schema: z.object({
    name: z.string(),
    status,
    category: z.string().default('other'),
    audience: z.array(z.string()).default([]),
    summary: opt,
    description: opt,
    meets: opt,
    venue: opt,
    address: opt,
    postcode: opt,
    website: opt,
    facebook: opt,
    contactEmail: opt,
    contactPhone: opt,
    source: opt,
    submittedAt: opt,
  }),
});

// Editable pages (About), one .mdoc file each, edited in the admin under Pages.
const pages = defineCollection({
  loader: glob({ pattern: '*.mdoc', base: './src/content/pages' }),
  schema: z.object({ title: z.string(), description: opt }),
});

export const collections = { listings, categories, posts, events, groups, pages };
