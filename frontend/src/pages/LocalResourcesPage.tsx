import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Search,
  Phone,
  ShieldCheck,
  AlertTriangle,
  Navigation,
  Plus,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { LocalHealthResource } from '../types';
import { SpeakButton } from '../components/SpeakGuide';

const RESOURCE_TYPE_LABELS: Record<string, string> = {
  government_hospital: 'Government Hospital',
  phc: 'Primary Health Centre (PHC)',
  clinic: 'Clinic',
  pharmacy: 'Pharmacy / Jan Aushadhi',
  emergency_contact: 'Emergency Helpline',
  public_health_service: 'Public Health Service',
};

export const LocalResourcesPage: React.FC = () => {
  const { user, selectedLanguage } = useAuth();
  const [resources, setResources] = useState<LocalHealthResource[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [queryText, setQueryText] = useState('');
  const [areaText, setAreaText] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locationNote, setLocationNote] = useState<string | null>(null);

  // Admin Create Form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<LocalHealthResource['resource_type']>('phc');
  const [newAddress, setNewAddress] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newDistrict, setNewDistrict] = useState('');
  const [newState, setNewState] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newHours, setNewHours] = useState('');
  const [newSource, setNewSource] = useState('');

  const loadResources = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await api.searchHealthResources({
        query: queryText.trim() || undefined,
        area: areaText.trim() || undefined,
        resource_type: resourceType || undefined,
        verified_only: verifiedOnly,
        include_inactive: user?.role === 'admin',
        latitude: coords?.lat,
        longitude: coords?.lon,
      });
      setResources(list || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load health resources right now.');
    } finally {
      setIsLoading(false);
    }
  }, [queryText, areaText, resourceType, verifiedOnly, coords, user?.role]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const handleRequestLocation = () => {
    setLocationNote(null);
    if (!('geolocation' in navigator)) {
      setLocationNote('Location sharing is not supported on this browser. Please type your village or district.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocationNote('Location received. Sorting facilities with known coordinates nearest first.');
      },
      () => {
        setLocationNote('Location permission was declined or unavailable. Please enter your village or district manually.');
      },
      { timeout: 6000 }
    );
  };

  const handleAdminCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await api.createHealthResource({
        name: newName.trim(),
        resource_type: newType,
        address: newAddress.trim() || null,
        village_or_area: newArea.trim(),
        district: newDistrict.trim(),
        state: newState.trim(),
        phone_number: newPhone.trim() || null,
        opening_hours: newHours.trim() || null,
        source_name: newSource.trim(),
      });
      setNewName('');
      setNewAddress('');
      setNewArea('');
      setNewDistrict('');
      setNewState('');
      setNewPhone('');
      setNewHours('');
      setNewSource('');
      setShowCreateForm(false);
      setStatusMsg('Resource added as Unverified. Use "Mark Verified" once confirmed against official records.');
      await loadResources();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add health resource.');
    }
  };

  const handleAdminVerify = async (id: number, status: 'verified' | 'needs_review') => {
    setErrorMsg(null);
    try {
      await api.verifyHealthResource(id, { verification_status: status });
      setStatusMsg(`Updated verification status to "${status}".`);
      await loadResources();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update verification status.');
    }
  };

  const handleToggleActive = async (res: LocalHealthResource) => {
    try {
      await api.updateHealthResource(res.id, { is_active: !res.is_active });
      await loadResources();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update listing visibility.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-2xl sm:text-3xl text-[#18201B]">
                Verified Local Health Resources
              </h1>
              <p className="text-base text-[#47524B] mt-1">
                Search official helplines and administrator-verified clinics, PHCs, government hospitals, and pharmacies by village or district.
              </p>
            </div>
          </div>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Add Local Facility</span>
            </button>
          )}
        </div>

        {/* Search & Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#47524B] absolute left-3.5 top-4" aria-hidden="true" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search facility or helpline..."
              className="w-full min-h-12 pl-10 pr-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
            />
          </div>
          <div className="relative">
            <MapPin className="w-4 h-4 text-[#47524B] absolute left-3.5 top-4" aria-hidden="true" />
            <input
              type="text"
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
              placeholder="Village, block, or district..."
              className="w-full min-h-12 pl-10 pr-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
            />
          </div>
          <select
            aria-label="Filter by facility type"
            value={resourceType}
            onChange={(e) => setResourceType(e.target.value)}
            className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
          >
            <option value="">All Resource Types</option>
            {Object.entries(RESOURCE_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRequestLocation}
              className="flex-1 min-h-12 px-3 py-2 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] hover:bg-[#EAF3E9] text-sm font-semibold text-[#004526] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              <span>Near Me</span>
            </button>
            <label className="min-h-12 px-3 py-2 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] inline-flex items-center gap-1.5 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="w-4 h-4 accent-[#004526]"
              />
              <span>Verified</span>
            </label>
          </div>
        </div>

        {locationNote && (
          <p className="text-sm text-[#004526] font-medium">{locationNote}</p>
        )}
      </section>

      {/* Strict Notice */}
      <div className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] p-4 text-[#542105] flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-sm sm:text-base">
          <strong>Important Notice:</strong> Facility hours, doctors on duty, and phone availability may change. Only verified public helplines (108 Ambulance &amp; 104 Health Helpline) are preloaded; local clinics must be added and verified from official district directories.
        </p>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] p-4 text-[#09522F] flex items-center gap-2 font-semibold">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] p-4 text-[#410002] font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Admin Add Resource Form */}
      {showCreateForm && user?.role === 'admin' && (
        <form onSubmit={handleAdminCreate} className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
          <h2 className="font-heading text-xl text-[#18201B]">Add Facility from Official Source</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1">Facility / Service Name *</label>
              <input
                required
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Block PHC Rampur"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Type *</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as LocalHealthResource['resource_type'])}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                {Object.entries(RESOURCE_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Village / Area *</label>
              <input
                required
                type="text"
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                placeholder="e.g., Rampur"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">District *</label>
              <input
                required
                type="text"
                value={newDistrict}
                onChange={(e) => setNewDistrict(e.target.value)}
                placeholder="e.g., Sitapur"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">State *</label>
              <input
                required
                type="text"
                value={newState}
                onChange={(e) => setNewState(e.target.value)}
                placeholder="e.g., Uttar Pradesh"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Official Phone (leave empty if unconfirmed)</label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Opening Hours (only if verified)</label>
              <input
                type="text"
                value={newHours}
                onChange={(e) => setNewHours(e.target.value)}
                placeholder="e.g., Mon–Sat 08:00–14:00"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Official Source Name *</label>
              <input
                required
                type="text"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                placeholder="e.g., District Health Department Portal"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold mb-1">Address / Landmark</label>
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="submit"
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer"
            >
              Save Unverified Listing
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-white border border-[#C0C9BF] font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Results List */}
      {isLoading ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center text-[#47524B]">
          Searching verified health resources...
        </div>
      ) : resources.length === 0 ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center space-y-2">
          <MapPin className="w-8 h-8 text-[#004526] mx-auto" aria-hidden="true" />
          <p className="text-lg font-semibold text-[#18201B]">No matching local clinics found yet</p>
          <p className="text-base text-[#47524B]">
            Try clearing your area filter to view verified national public health helplines (108 and 104), or ask your ASHA worker/admin to add verified district clinics.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resources.map((r) => (
            <article
              key={r.id}
              className={`bg-white border rounded-2xl p-5 space-y-3 ${
                r.is_active ? 'border-[#C0C9BF]' : 'border-[#BA1A1A] opacity-75'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-[#004526]">
                    {RESOURCE_TYPE_LABELS[r.resource_type] || r.resource_type}
                  </span>
                  <h3 className="font-heading text-xl text-[#18201B] mt-0.5">{r.name}</h3>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                    r.verification_status === 'verified'
                      ? 'bg-[#EAF3E9] text-[#09522F]'
                      : r.verification_status === 'needs_review'
                      ? 'bg-[#FFDAD6] text-[#BA1A1A]'
                      : 'bg-[#FFEDE6] text-[#542105]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {r.verification_status === 'verified'
                      ? 'Verified'
                      : r.verification_status === 'needs_review'
                      ? 'Needs Review'
                      : 'Unverified'}
                  </span>
                </span>
              </div>

              <div className="text-sm sm:text-base text-[#18201B] space-y-1">
                <p>
                  {r.village_or_area}, {r.district}, {r.state}
                  {r.pincode ? ` - ${r.pincode}` : ''}
                </p>
                {r.address && <p className="text-sm text-[#47524B]">{r.address}</p>}
                {r.opening_hours && (
                  <p className="text-sm text-[#47524B]">Hours: {r.opening_hours}</p>
                )}
              </div>

              <div className="text-xs text-[#47524B] bg-[#F8FAF4] border border-[#E6ECE5] rounded-xl p-2.5">
                <p>
                  <strong>Source:</strong> {r.source_name}
                  {r.last_verified_date ? ` • Verified on ${r.last_verified_date}` : ''}
                </p>
                <p className="mt-0.5">{r.disclaimer_note}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {r.phone_number && (
                  <a
                    href={`tel:${r.phone_number.replace(/\s+/g, '')}`}
                    className="min-h-12 px-4 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    <span className="font-mono">Call {r.phone_number}</span>
                  </a>
                )}

                {r.latitude !== null && r.latitude !== undefined && r.longitude !== null && r.longitude !== undefined && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=15/${r.latitude}/${r.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-12 px-4 py-2 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                    <span>View Map</span>
                  </a>
                )}

                <SpeakButton
                  text={`${r.name}. ${RESOURCE_TYPE_LABELS[r.resource_type] || ''}. ${r.village_or_area}, ${r.district}. ${
                    r.phone_number ? `Phone ${r.phone_number}.` : ''
                  } ${r.opening_hours || ''}`}
                  language={selectedLanguage}
                  compact
                />
              </div>

              {user?.role === 'admin' && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6ECE5]">
                  {r.verification_status !== 'verified' && (
                    <button
                      type="button"
                      onClick={() => handleAdminVerify(r.id, 'verified')}
                      className="min-h-12 px-3 py-1.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#09522F] text-xs font-bold cursor-pointer"
                    >
                      Mark Verified
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAdminVerify(r.id, 'needs_review')}
                    className="min-h-12 px-3 py-1.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-xs font-bold cursor-pointer"
                  >
                    Flag Needs Review
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(r)}
                    className="min-h-12 px-3 py-1.5 rounded-xl bg-white border border-[#C0C9BF] text-[#47524B] text-xs font-bold cursor-pointer"
                  >
                    {r.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
