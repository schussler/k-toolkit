# Testing Requirements

## Minimum Test Coverage: 80%

Test types, each where the system has that layer:
1. **Unit Tests** - Individual functions, utilities, components
2. **Integration Tests** - API endpoints, database operations
3. **E2E Tests** - Critical user flows (framework chosen per language)

## Test-Driven Development

A change that has an acceptance criterion gets its test before its code:
1. Write test first (RED)
2. Run test - it should FAIL, and for the reason you expect
3. Write minimal implementation (GREEN)
4. Run test - it should PASS
5. Refactor (IMPROVE)
6. Verify coverage (80%+)

A change with no behaviour effect (refactor, dependency, typo, rename) needs no new test: the existing tests
staying green is the evidence.

In a `k-task` with a spec, the failing tests are written by the **test-author** agent from the approved
spec alone, before the session writes the code they cover: all at once in a one-slice task, slice by slice
otherwise. Outside the command, the session drives the cycle itself.

## Isolation

Tests and gates run isolated from the machine of the person using it: headless or in their own window, without
moving the cursor, stealing focus, playing sound or using the person's real browser profile. When a test needs
one of these, it fakes that capability in test mode.

- **Each test file gets its own logical database**, created from a template database that has the migrations
  applied once per run (`CREATE DATABASE ... TEMPLATE` in Postgres, or the stack's equivalent), and dropped at
  the end. No global lock over a shared database and no database server per test file, unless the test needs
  another image or a database without the migrations, and says why. A shared database with a lock turns the
  runner's parallelism into a queue, and a server per file repeats every migration for every file.
- **No wall-clock waits to observe behaviour.** Use a controlled clock or a configurable interval in test mode,
  without changing production behaviour; a wait for a condition has a short, named deadline. Fixed waits are
  where timing flakes come from, and raising the wait trades flakiness for slowness.
- **An interrupted run leaves nothing behind**: no database or container that affects the next run.

## Troubleshooting Test Failures

1. Check test isolation
2. Verify mocks are correct
3. Fix implementation, not tests (unless tests are wrong)
4. Use the **tdd-guide** agent if the cycle is stuck

## Agent Support

- **test-author** - writes the failing tests from the approved spec, with a clean context, in `k-task`
- **tdd-guide** - drives the red/green/refactor cycle in the session, outside `k-task`

## Test Structure (AAA Pattern)

Prefer Arrange-Act-Assert structure for tests:

```typescript
test('calculates similarity correctly', () => {
  // Arrange
  const vector1 = [1, 0, 0]
  const vector2 = [0, 1, 0]

  // Act
  const similarity = calculateCosineSimilarity(vector1, vector2)

  // Assert
  expect(similarity).toBe(0)
})
```

### Test Naming

Use descriptive names that explain the behavior under test:

```typescript
test('returns empty array when no markets match query', () => {})
test('throws error when API key is missing', () => {})
test('falls back to substring search when Redis is unavailable', () => {})
```
