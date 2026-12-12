import { defineCollection, z } from 'astro:content';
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
    companyNumber: opt,
    claimed: z.boolean().default(false),
    featured: z.boolean().default(false),
    source: opt,
    lastChecked: opt,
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
    reviewLinks: z.array(z.object({ site: z.string(), url: z.string() })).optional().nullable(),
  }),
});

const categories = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/categories' }),
  schema: z.object({ name: z.string(), intro: opt }),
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

export const collections = { listings, categories, posts };
