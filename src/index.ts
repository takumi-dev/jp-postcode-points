/** A postal code may identify several areas, even across prefecture lines. */
export interface PostalPoint {
  readonly postcode: string;
  readonly lat: number;
  readonly lng: number;
  readonly name: string;
  readonly precision: 'town' | 'municipality' | 'postcode';
  readonly jis?: string;
}
export type LookupResult =
  | { status: 'invalid' }
  | { status: 'missing'; postcode: string }
  | { status: 'unique'; postcode: string; point: PostalPoint }
  | { status: 'multiple'; postcode: string; points: readonly PostalPoint[] };
/** Preserve leading zeros. Reject ambiguous numeric inputs and partial postcodes.
 * @example
 * normalizePostcode('〒０６０－０００１') // '0600001'
 */
export function normalizePostcode(input: unknown): string | undefined {
  if (typeof input !== 'string') return;
  const match = /^〒?\s*([0-9]{3})\s*[-‐‑−ー]?\s*([0-9]{4})$/.exec(
    input.normalize('NFKC').trim(),
  );
  return match ? match[1]! + match[2]! : undefined;
}
function checked(p: PostalPoint) {
  const postcode = normalizePostcode(p.postcode);
  if (
    !postcode ||
    !Number.isFinite(p.lat) ||
    !Number.isFinite(p.lng) ||
    p.lat < 18 ||
    p.lat > 48 ||
    p.lng < 120 ||
    p.lng > 156
  )
    throw new RangeError('Invalid Japanese postcode or coordinate pair');
  if (
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    !['town', 'municipality', 'postcode'].includes(p.precision)
  )
    throw new TypeError('Invalid name or precision');
  if (
    p.jis !== undefined &&
    (typeof p.jis !== 'string' || !/^\d{5}$/.test(p.jis))
  )
    throw new TypeError('Invalid municipality code');
  return Object.freeze({
    postcode,
    name: p.name.trim(),
    lat: p.lat,
    lng: p.lng,
    precision: p.precision,
    ...(p.jis === undefined ? {} : { jis: p.jis }),
  });
}
/** Create a reusable offline lookup. Exact duplicate records are collapsed.
 * @example
 * const lookup = createPostalIndex(rows)
 * lookup('618-0000', { prefecture: '26' })
 */
export function createPostalIndex(records: Iterable<PostalPoint>) {
  const buckets = new Map<string, Map<string, PostalPoint>>();
  for (const raw of records) {
    const p = checked(raw),
      bucket = buckets.get(p.postcode) ?? new Map<string, PostalPoint>();
    bucket.set(JSON.stringify(p), p);
    buckets.set(p.postcode, bucket);
  }
  return (
    input: string,
    { prefecture, jis }: { prefecture?: string; jis?: string } = {},
  ): LookupResult => {
    const postcode = normalizePostcode(input);
    if (!postcode) return { status: 'invalid' };
    if (
      prefecture !== undefined &&
      !/^(0[1-9]|[1-3][0-9]|4[0-7])$/.test(prefecture)
    )
      throw new RangeError('Expected a two-digit prefecture code');
    if (jis !== undefined && !/^\d{5}$/.test(jis))
      throw new RangeError('Expected a five-digit municipality code');
    const points = Array.from(buckets.get(postcode)?.values() ?? []).filter(
      (p) =>
        (prefecture === undefined || p.jis?.startsWith(prefecture)) &&
        (jis === undefined || p.jis === jis),
    );
    if (!points.length) return { status: 'missing', postcode };
    return points.length === 1
      ? { status: 'unique', postcode, point: points[0]! }
      : { status: 'multiple', postcode, points: Object.freeze(points) };
  };
}
/** Load one prefix shard on demand. Failed requests can be retried.
 * Use one instance per dataset revision. The cache is local to each instance.
 */
export function createPostalLookup(
  load: (prefix: string) => Promise<readonly PostalPoint[]>,
) {
  const cache = new Map<
    string,
    Promise<ReturnType<typeof createPostalIndex>>
  >();
  return async (
    input: string,
    options?: Parameters<ReturnType<typeof createPostalIndex>>[1],
  ): Promise<LookupResult> => {
    const postcode = normalizePostcode(input);
    if (!postcode) return { status: 'invalid' };
    const prefix = postcode.slice(0, 3);
    let pending = cache.get(prefix);
    if (!pending) {
      pending = load(prefix)
        .then((rows) => {
          if (
            rows.some((p) => !normalizePostcode(p.postcode)?.startsWith(prefix))
          )
            throw new RangeError('Wrong shard');
          return createPostalIndex(rows);
        })
        .catch((error) => {
          cache.delete(prefix);
          throw error;
        });
      cache.set(prefix, pending);
    }
    return (await pending)(postcode, options);
  };
}
/** Project one jpac CSV record onto public fields. Skip missing or unresolved positions. */
export function fromJpac(
  record: Readonly<Record<string, string>>,
  { autoOnly = false }: { autoOnly?: boolean } = {},
): PostalPoint | undefined {
  // A unique crosswalk link does not imply a unique town per postcode.
  if (
    autoOnly &&
    (record.postal_status !== 'auto' ||
      record.mlit_status !== 'auto' ||
      record.postal_is_unique !== 'true' ||
      record.mlit_is_unique !== 'true')
  )
    return;
  const {
    postal_code,
    mlit_latitude,
    mlit_longitude,
    jis_city_code,
    mlit_relation_type,
  } = record;
  if (
    !postal_code?.trim() ||
    !mlit_latitude?.trim() ||
    !mlit_longitude?.trim() ||
    !jis_city_code ||
    !['exact', 'equivalent'].includes(mlit_relation_type ?? '')
  )
    return;
  return checked({
    postcode: postal_code,
    jis: jis_city_code,
    lat: Number(mlit_latitude),
    lng: Number(mlit_longitude),
    precision: 'town',
    name: [
      record.pref_name,
      record.city_name,
      record.ward_name,
      record.town_name,
    ]
      .filter(Boolean)
      .join(''),
  });
}
