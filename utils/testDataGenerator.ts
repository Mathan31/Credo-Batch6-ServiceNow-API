/**
 * utils/testDataGenerator.ts
 * --------------------------
 * Builds dynamic (random) payloads with Faker.
 *
 * Why random data?  Static JSON data is great for known, repeatable cases.
 * Random data catches assumptions (length, special characters) and makes
 * each record unique, so queries can find exactly "our" record.
 *
 * Every generated short_description starts with TEST_PREFIX. This tag makes
 * framework-created records easy to recognise (and safely clean up) on the
 * instance - we never touch records without it.
 */
import { faker } from '@faker-js/faker';

export const TEST_PREFIX = '[PW-API]';

/** Short unique id - helps you find a specific test record in ServiceNow. */
export function uniqueTag(): string {
  return faker.string.alphanumeric({ length: 8, casing: 'upper' });
}

/** Payload for the incident table. ServiceNow choice values are strings. */
export function generateIncident(): Record<string, string> {
  return {
    short_description: `${TEST_PREFIX} ${faker.hacker.phrase()} #${uniqueTag()}`,
    description: faker.lorem.paragraph(),
    urgency: faker.helpers.arrayElement(['1', '2', '3']),
    impact: faker.helpers.arrayElement(['1', '2', '3']),
    category: faker.helpers.arrayElement(['inquiry', 'software', 'hardware', 'network']),
    contact_type: faker.helpers.arrayElement(['email', 'phone', 'self-service']),
  };
}

/** Payload for the change_request table (a low-risk "normal" change). */
export function generateChangeRequest(): Record<string, string> {
  return {
    short_description: `${TEST_PREFIX} ${faker.company.catchPhrase()} #${uniqueTag()}`,
    description: faker.lorem.paragraph(),
    type: 'normal',
    priority: faker.helpers.arrayElement(['3', '4']),
    justification: faker.lorem.sentence(),
    implementation_plan: faker.lorem.sentences(2),
    backout_plan: faker.lorem.sentences(2),
    test_plan: faker.lorem.sentences(2),
  };
}

/**
 * Adds a unique suffix to a static JSON payload's short_description so
 * that parallel runs never collide and queries can find this exact record.
 */
export function withUniqueShortDescription<T extends { short_description: string }>(payload: T): T {
  return { ...payload, short_description: `${payload.short_description} #${uniqueTag()}` };
}
