# Common Patterns

Follow the nearest working example and preserve public contracts. For a new project,
consider a maintained starter only when it solves concrete setup needs. Check its license,
dependencies and fit before adoption.

Keep data access direct when there is one straightforward operation. Extract a repository
when callers share persistence policy or need isolation from distinct storage backends.
Expose only operations callers use.

Match existing API status, error and pagination conventions. Add an envelope only when
the contract needs it. Test what clients actually receive.
