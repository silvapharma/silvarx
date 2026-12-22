import { useState } from 'react';
import { Building2 } from 'lucide-react';
import type { Lang } from '../types/silva';

const FACTORY_COVER_SRC = '/assets/aistudio/silva_pharmaceuticals_limited_cover_c62a62b6.jfif';

interface HomeViewProps {
  lang?: Lang;
}

export function HomeView(_props: HomeViewProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <section className="mx-auto w-full max-w-5xl py-4 md:py-8">
      <article className="overflow-hidden rounded-3xl bg-white border border-[#DCE3F0]">
        <div className="w-full bg-[#E8EEF7]">
          {imageError ? (
            <div className="flex aspect-[21/9] w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#0D2B6B] to-[#16428A] px-6 text-center text-white">
              <Building2 className="h-10 w-10 opacity-90" />
              <p className="text-lg font-semibold tracking-tight">
                সিলভা ফার্মাসিউটিক্যালস পিএলসি
              </p>
            </div>
          ) : (
            <img
              src={FACTORY_COVER_SRC}
              alt="সিলভা ফার্মাসিউটিক্যালস পিএলসি ফ্যাক্টরি"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="block h-auto w-full object-cover"
            />
          )}
        </div>

        <div className="px-6 py-7 sm:px-9 sm:py-10 md:px-12 md:py-12">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F1C36] sm:text-3xl">
            সিলভা ফার্মাসিউটিক্যালস পিএলসি
          </h1>

          <div className="mt-5 max-w-[72ch] space-y-5 text-[15px] leading-[1.9] text-[#283A58] sm:text-base sm:leading-[1.95]">
            <p className="text-[#0F1C36]">
              <strong>
                মানবজীবনের কষ্ট লাঘব এবং মানুষের জন্য উন্নত স্বাস্থ্যসেবা নিশ্চিত করার প্রত্যয় নিয়ে
                ২০০৩ সালে বাংলাদেশে যাত্রা শুরু করে সিলভা ফার্মাসিউটিক্যালস পিএলসি।
              </strong>
            </p>

            <p>
              গুণগত মান, নিরাপত্তা ও নৈতিকতার প্রতি অঙ্গীকারবদ্ধ সিলভা ফার্মাসিউটিক্যালস পিএলসি
              আন্তর্জাতিক মানদণ্ড অনুসরণ করে উৎপাদন ও গুণগত মান নিয়ন্ত্রণ কার্যক্রম পরিচালনায়
              প্রতিশ্রুতিবদ্ধ। প্রতিষ্ঠানটি GMP এবং প্রযোজ্য FDA-সংক্রান্ত মানদণ্ড অনুসরণের মাধ্যমে
              ওষুধের গুণগত মান ও নিরাপত্তা নিশ্চিত করতে সচেষ্ট।
            </p>

            <p>
              প্রতিষ্ঠানের আধুনিক উৎপাদন কারখানায় উন্নত প্রযুক্তির যন্ত্রপাতি ব্যবহার করা হয়। পাশাপাশি,
              অত্যাধুনিক যন্ত্রপাতিতে সজ্জিত Quality Control Laboratory-এর মাধ্যমে Good Laboratory
              Practice (GLP) নির্দেশিকা অনুসরণ করে প্রতিটি পণ্যের গুণগত মান ও ধারাবাহিকতা নিশ্চিত
              করার প্রচেষ্টা অব্যাহত রয়েছে।
            </p>

            <p>
              <strong className="text-[#0F1C36]">গবেষণা ও উন্নয়ন (R&amp;D)</strong> বিভাগ
              প্রতিনিয়ত নতুন ধারণা, উদ্ভাবন ও গবেষণার মাধ্যমে আরও উন্নত ও কার্যকর স্বাস্থ্যসেবা
              সমাধান তৈরিতে কাজ করে যাচ্ছে। অন্যদিকে, দেশব্যাপী বিস্তৃত বিতরণব্যবস্থার মাধ্যমে
              প্রত্যন্ত অঞ্চলসহ সর্বশেষ পর্যায়ের গ্রাহকের কাছে ওষুধ পৌঁছে দিতে প্রতিষ্ঠানটি
              প্রতিশ্রুতিবদ্ধ।
            </p>

            <p>
              সিলভা ফার্মাসিউটিক্যালস পিএলসির ব্যবস্থাপনা পর্ষদে রয়েছেন অভিজ্ঞ ও দক্ষ ব্যবসায়িক
              পেশাজীবীরা। তাঁদের দূরদর্শী চিন্তাভাবনা, অভিজ্ঞতা ও গতিশীল নেতৃত্ব প্রতিষ্ঠানটিকে
              উৎকর্ষের পথে এগিয়ে নিয়ে যাচ্ছে।
            </p>

            <p>
              প্রতিষ্ঠানের সবচেয়ে বড় শক্তি এর নিবেদিতপ্রাণ কর্মীবাহিনী। প্রায় ১,২০০ কর্মীর সম্মিলিত
              প্রচেষ্টা, পারস্পরিক সহযোগিতা, জ্ঞান বিনিময় এবং দলগত কাজের মাধ্যমে প্রতিষ্ঠানটি
              প্রতিনিয়ত এগিয়ে চলেছে। সিলভা বিশ্বাস করে, প্রতিষ্ঠানের সাফল্য নির্ভর করে প্রত্যেক
              কর্মীর দায়িত্বশীলতা, সমন্বয় ও সম্মিলিত প্রচেষ্টার ওপর।
            </p>

            <div className="border-t border-[#DCE3F0] pt-6 space-y-3">
              <h2 className="text-xl font-bold tracking-tight text-[#0D2B6B]">
                সিলভার পথচলা
              </h2>
              <ul className="space-y-2 text-[#0F1C36] tabular-nums">
                <li className="flex items-baseline gap-2">
                  <span aria-hidden="true" className="text-[#0D2B6B]">•</span>
                  <span>
                    <strong className="font-bold text-[#0F1C36]">২০০৩</strong> — যাত্রা শুরু
                  </span>
                </li>
                <li className="flex items-baseline gap-2">
                  <span aria-hidden="true" className="text-[#0D2B6B]">•</span>
                  <span>
                    <strong className="font-bold text-[#0F1C36]">১,২০০</strong> — কর্মীবাহিনী
                  </span>
                </li>
              </ul>
            </div>

            <div className="border-t border-[#DCE3F0] pt-6 space-y-4">
              <h2 className="text-xl font-bold tracking-tight text-[#0D2B6B]">
                আধুনিক প্রযুক্তি ও দক্ষ জনবলের সমন্বয়ে অগ্রযাত্রা
              </h2>

              <p>
                সিলভা ফার্মাসিউটিক্যালস পিএলসি প্রতিষ্ঠার শুরু থেকেই দেশের মানুষের জন্য মানসম্মত ও
                সাশ্রয়ী স্বাস্থ্যসেবা নিশ্চিত করার লক্ষ্যে কাজ করে যাচ্ছে। এ উদ্দেশ্যে প্রতিষ্ঠানটি
                গড়ে তুলেছে আধুনিক প্রযুক্তি ও উন্নত যন্ত্রপাতিসমৃদ্ধ একটি ফার্মাসিউটিক্যাল উৎপাদন
                কারখানা।
              </p>

              <p>
                উন্নত প্রযুক্তির পাশাপাশি প্রতিষ্ঠানটি নিয়োজিত করেছে অভিজ্ঞ ও দক্ষ ফার্মাসিস্ট,
                বিজ্ঞানী, রসায়নবিদ এবং চিকিৎসকসহ বিভিন্ন পেশার বিশেষজ্ঞদের। তাঁদের সম্মিলিত জ্ঞান,
                দক্ষতা ও আন্তরিক প্রচেষ্টায় তৈরি হচ্ছে মানুষের জীবন ও সুস্বাস্থ্য রক্ষায় প্রয়োজনীয়
                ওষুধ।
              </p>

              <p className="text-[#0F1C36] pt-1">
                <strong>
                  সিলভা ফার্মাসিউটিক্যালস পিএলসির লক্ষ্য শুধু ওষুধ উৎপাদন নয়; বরং গুণগত মান,
                  উদ্ভাবন ও মানুষের কল্যাণকে সর্বোচ্চ গুরুত্ব দিয়ে একটি সুস্থ আগামী গড়ে তোলা।
                </strong>
              </p>
            </div>
          </div>
        </div>
      </article>
    </section>
  );
}
