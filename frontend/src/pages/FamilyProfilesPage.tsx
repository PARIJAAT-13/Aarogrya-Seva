import React, { useState } from 'react';
import {
  Users,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { FamilyMember } from '../types';

interface FamilyProfilesPageProps {
  onNavigateTab: (tab: string) => void;
}

export const FamilyProfilesPage: React.FC<FamilyProfilesPageProps> = ({ onNavigateTab }) => {
  const {
    familyMembers,
    activeFamilyMember,
    setActiveFamilyMember,
    refreshFamilyMembers,
  } = useAuth();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [relationshipType, setRelationshipType] = useState('Child');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('Female');
  const [bloodGroup, setBloodGroup] = useState('');
  const [village, setVillage] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('Hindi');
  const [isDependent, setIsDependent] = useState(true);
  const [guardianConsentGiven, setGuardianConsentGiven] = useState(false);
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setFullName('');
    setRelationshipType('Child');
    setDateOfBirth('');
    setGender('Female');
    setBloodGroup('');
    setVillage('');
    setPreferredLanguage('Hindi');
    setIsDependent(true);
    setGuardianConsentGiven(false);
    setNotes('');
    setShowForm(false);
  };

  const openEdit = (m: FamilyMember) => {
    setEditingId(m.id);
    setFullName(m.full_name);
    setRelationshipType(m.relationship_type);
    setDateOfBirth(m.date_of_birth || '');
    setGender(m.gender);
    setBloodGroup(m.blood_group || '');
    setVillage(m.village || '');
    setPreferredLanguage(m.preferred_language);
    setIsDependent(m.is_dependent);
    setGuardianConsentGiven(m.guardian_consent_given);
    setNotes(m.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (isDependent && !guardianConsentGiven) {
      setErrorMsg('Please confirm guardian or family consent before saving a dependent profile.');
      return;
    }

    const payload = {
      full_name: fullName.trim(),
      relationship_type: relationshipType,
      date_of_birth: dateOfBirth || null,
      gender,
      blood_group: bloodGroup.trim() || null,
      village: village.trim() || null,
      preferred_language: preferredLanguage,
      is_dependent: isDependent,
      guardian_consent_given: isDependent ? guardianConsentGiven : true,
      notes: notes.trim() || null,
    };

    try {
      if (editingId) {
        await api.updateFamilyMember(editingId, payload);
        setStatusMsg(`Updated profile for ${payload.full_name}.`);
      } else {
        await api.createFamilyMember(payload);
        setStatusMsg(`Added family profile for ${payload.full_name}.`);
      }
      await refreshFamilyMembers();
      resetForm();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save family member profile.');
    }
  };

  const handleDeactivate = async (member: FamilyMember) => {
    setErrorMsg(null);
    try {
      await api.deactivateFamilyMember(member.id);
      if (activeFamilyMember?.id === member.id) {
        setActiveFamilyMember(null);
      }
      setConfirmRemoveId(null);
      setStatusMsg(`Removed ${member.full_name} from active family profiles.`);
      await refreshFamilyMembers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not remove family member.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-2xl sm:text-3xl text-[#18201B]">Family Profiles</h1>
              <p className="text-base text-[#47524B] mt-1">
                Manage health documents, medicine schedules, and Sevak chats separately for children, parents, or spouses under one phone.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>Add Family Member</span>
          </button>
        </div>

        {/* Active Profile Switch */}
        <div className="mt-5 pt-4 border-t border-[#E6ECE5] flex flex-wrap items-center justify-between gap-3">
          <div className="text-base text-[#18201B]">
            Currently active:{' '}
            <strong className="text-[#004526]">
              {activeFamilyMember
                ? `${activeFamilyMember.full_name} (${activeFamilyMember.relationship_type})`
                : 'Self (Primary Account)'}
            </strong>
          </div>
          {activeFamilyMember && (
            <button
              type="button"
              onClick={() => setActiveFamilyMember(null)}
              className="min-h-12 px-4 py-2 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] hover:bg-[#EAF3E9] text-sm font-semibold text-[#004526] cursor-pointer"
            >
              Switch Back to Self
            </button>
          )}
        </div>
      </section>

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

      {/* Add / Edit Form */}
      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
          <h2 className="font-heading text-xl text-[#18201B]">
            {editingId ? 'Edit Family Member' : 'Add New Family Member'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Full Name *</label>
              <input
                required
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Meena Devi"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Relationship *</label>
              <select
                value={relationshipType}
                onChange={(e) => setRelationshipType(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                <option value="Child">Child</option>
                <option value="Spouse">Spouse</option>
                <option value="Parent">Parent / Elder</option>
                <option value="Other">Other Family Member</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Gender *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Preferred Language</label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi (हिन्दी)</option>
                <option value="Telugu">Telugu (తెలుగు)</option>
                <option value="Marathi">Marathi (मराठी)</option>
                <option value="Gujarati">Gujarati (ગુજરાતી)</option>
                <option value="Bengali">Bengali (বাংলা)</option>
                <option value="Tamil">Tamil (தமிழ்)</option>
                <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Date of Birth (optional)</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Blood Group (optional)</label>
              <input
                type="text"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                placeholder="e.g., B+"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Village / Area (optional)</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="e.g., Rampur"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#18201B] mb-1">Notes (allergies or conditions)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Allergic to penicillin"
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] p-4 space-y-2">
            <label className="flex items-center gap-2.5 text-base font-medium text-[#18201B] cursor-pointer">
              <input
                type="checkbox"
                checked={isDependent}
                onChange={(e) => setIsDependent(e.target.checked)}
                className="w-5 h-5 accent-[#004526]"
              />
              <span>This person is a child or dependent managed by me</span>
            </label>
            {isDependent && (
              <label className="flex items-start gap-2.5 text-sm sm:text-base text-[#542105] bg-[#FFEDE6] border border-[#FDAB84] rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={guardianConsentGiven}
                  onChange={(e) => setGuardianConsentGiven(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-[#004526]"
                />
                <span>
                  I confirm I am the parent, guardian, or authorized family caregiver and have permission to keep their health documents and reminders on this account.
                </span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold cursor-pointer"
            >
              {editingId ? 'Save Changes' : 'Add Profile'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-white border border-[#C0C9BF] text-[#18201B] font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Family List */}
      {familyMembers.length === 0 ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center space-y-2">
          <Users className="w-8 h-8 text-[#004526] mx-auto" aria-hidden="true" />
          <p className="text-lg font-semibold text-[#18201B]">No additional family profiles added yet</p>
          <p className="text-base text-[#47524B]">
            Your documents and reminders are currently saved for your own primary profile.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {familyMembers.map((m) => {
            const isActive = activeFamilyMember?.id === m.id;
            return (
              <article
                key={m.id}
                className={`bg-white rounded-2xl p-5 border space-y-3 ${
                  isActive ? 'border-[#004526] ring-1 ring-[#004526]' : 'border-[#C0C9BF]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-xl text-[#18201B]">{m.full_name}</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3E9] text-[#004526] text-xs font-bold">
                        {m.relationship_type}
                      </span>
                    </div>
                    <p className="text-sm text-[#47524B] mt-1">
                      {m.gender} • Preferred language: {m.preferred_language}
                      {m.blood_group ? ` • Blood: ${m.blood_group}` : ''}
                    </p>
                    {m.is_dependent && (
                      <p className="text-xs text-[#09522F] flex items-center gap-1 mt-1 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Guardian consent confirmed</span>
                      </p>
                    )}
                    {m.notes && <p className="text-sm text-[#47524B] mt-1">Notes: {m.notes}</p>}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6ECE5]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFamilyMember(m);
                      setStatusMsg(`Switched active profile to ${m.full_name}.`);
                    }}
                    className={`min-h-12 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                      isActive
                        ? 'bg-[#004526] text-white'
                        : 'bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] hover:bg-[#DDECE0]'
                    }`}
                  >
                    {isActive ? 'Active Profile' : 'Select Profile'}
                  </button>

                  {isActive && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('documents')}
                      className="min-h-12 px-4 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#F8FAF4] text-sm font-semibold text-[#18201B] cursor-pointer"
                    >
                      View Documents
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="min-h-12 px-3 py-2 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] hover:bg-[#EAF3E9] text-sm font-semibold text-[#18201B] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(m.id)}
                    className="min-h-12 px-3 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#FFDAD6] hover:text-[#BA1A1A] text-sm font-semibold text-[#47524B] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>

                {confirmRemoveId === m.id && (
                  <div className="rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] p-3 text-[#410002] space-y-2">
                    <div className="flex items-start gap-2 text-sm font-semibold">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#BA1A1A]" aria-hidden="true" />
                      <span>
                        Remove {m.full_name} from your active family list? Past saved records remain intact in the archive.
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleDeactivate(m)}
                        className="min-h-12 px-4 py-1.5 rounded-xl bg-[#BA1A1A] text-white text-sm font-semibold cursor-pointer"
                      >
                        Yes, Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="min-h-12 px-4 py-1.5 rounded-xl bg-white border border-[#C0C9BF] text-[#18201B] text-sm font-semibold cursor-pointer"
                      >
                        Keep Profile
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
